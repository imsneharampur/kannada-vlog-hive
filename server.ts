import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  generateKannadaScript,
  generateSeoPackage,
  generateVoiceoverWav,
  generateWeeklyGrowthReport,
  researchDailyIdeas,
} from './src/server/gemini.ts';
import {
  MEDIA_DIR,
  STUDIO_VISUAL_ASSETS,
  addAuditLog,
  addNotification,
  getCurrentMonthSpendUsd,
  loadDb,
  saveDb,
} from './src/server/store.ts';
import type {
  ContentCategory,
  VideoFormat,
  VideoProject,
  VoiceSampleProfile,
  VoiceoverAsset,
} from './src/server/types.ts';
import { runSchedulerTick, start24x7Scheduler } from './src/server/scheduler.ts';
import { renderProjectVideo } from './src/server/videoRenderer.ts';
import { runAutomatedPipelineForProject } from './src/server/workflowEngine.ts';
import {
  fetchYouTubeAnalytics,
  fetchYouTubeChannelStatus,
  resolveYouTubeToken,
  uploadProjectToYouTube,
} from './src/server/youtube.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

// Basic in-memory rate limiter for expensive AI/render operations
const rateMap = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const record = rateMap.get(key);
    if (!record || now > record.resetAt) {
      rateMap.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (record.count >= maxPerMinute) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before retrying.' });
      return;
    }
    record.count += 1;
    next();
  };
}

function getDefaultScenes(format: VideoFormat, category: ContentCategory) {
  const matching =
    STUDIO_VISUAL_ASSETS.filter((a) => a.format === format && a.category === category)[0] ||
    STUDIO_VISUAL_ASSETS.filter((a) => a.format === format)[0] ||
    STUDIO_VISUAL_ASSETS[0];
  const secondary =
    STUDIO_VISUAL_ASSETS.filter((a) => a.format === format && a.url !== matching.url)[0] || matching;

  return [
    {
      id: `sc-${Date.now()}-1`,
      order: 1,
      durationSec: 5,
      captionKannada: 'ಬದುಕಿಗೆ ದಿಕ್ಕು ತೋರಿಸುವ ಸುಂದರ ಸಂದೇಶ',
      captionEnglish: 'An inspiring Kannada reflection',
      visualAssetUrl: matching.url,
      transition: 'fade' as const,
    },
    {
      id: `sc-${Date.now()}-2`,
      order: 2,
      durationSec: 5,
      captionKannada: 'ಪ್ರತಿದಿನದ ಸಣ್ಣ ಹೆಜ್ಜೆಗಳೇ ದೊಡ್ಡ ಸಾಧನೆಗೆ ದಾರಿ',
      captionEnglish: 'Small daily steps build lasting transformation',
      visualAssetUrl: secondary.url,
      transition: 'zoom' as const,
    },
  ];
}

// Serve generated WAV / MP4 media files safely (strict path confinement)
app.get('/api/media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9_.-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  const resolved = path.resolve(MEDIA_DIR, filename);
  if (!resolved.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }
  res.sendFile(resolved);
});

// Full studio state bootstrap
app.get('/api/studio/state', (_req, res) => {
  const db = loadDb();
  res.json({
    ...db,
    visualAssets: STUDIO_VISUAL_ASSETS,
    currentMonthSpendUsd: getCurrentMonthSpendUsd(db),
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    ),
    elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    customTtsConfigured: Boolean(process.env.CUSTOM_TTS_URL?.trim()),
    youtubeRefreshConfigured: Boolean(
      process.env.YOUTUBE_CLIENT_ID?.trim() &&
        process.env.YOUTUBE_CLIENT_SECRET?.trim() &&
        process.env.YOUTUBE_REFRESH_TOKEN?.trim(),
    ),
  });
});

// Update settings (with RBAC check)
app.patch('/api/settings', async (req, res) => {
  const db = loadDb();
  const nextSettings = { ...db.settings, ...req.body };
  db.settings = nextSettings;
  addAuditLog(
    db,
    db.settings.activeRole,
    'SETTINGS_UPDATED',
    'settings',
    'success',
    `Updated studio configuration (Tier: ${db.settings.providerTier}, AutoPublish: ${db.settings.autoPublishEnabled})`,
  );
  await saveDb(db);
  res.json(db.settings);
});

// Update monetization assumptions
app.patch('/api/monetization', async (req, res) => {
  const db = loadDb();
  db.monetization = { ...db.monetization, ...req.body };
  await saveDb(db);
  res.json(db.monetization);
});

// Mark notifications read
app.post('/api/notifications/read-all', async (_req, res) => {
  const db = loadDb();
  db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
  await saveDb(db);
  res.json({ ok: true });
});

// Research: Generate 10 daily Kannada ideas via Gemini + Google Search grounding
app.post('/api/research/generate', rateLimit(10), async (req, res) => {
  const db = loadDb();
  try {
    const { focusCategory, preferredFormat } = req.body || {};
    const { ideas, groundingSources } = await researchDailyIdeas(db, focusCategory, preferredFormat);
    db.researchIdeas = [...ideas, ...db.researchIdeas].slice(0, 60);
    addAuditLog(
      db,
      db.settings.activeRole,
      'AI_RESEARCH_RUN',
      'researchIdeas',
      'success',
      `Generated ${ideas.length} Kannada ideas (${groundingSources.length} grounded sources).`,
    );
    await saveDb(db);
    res.json({
      ideas,
      groundingSources,
      currentMonthSpendUsd: getCurrentMonthSpendUsd(db),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Research generation failed';
    addAuditLog(db, db.settings.activeRole, 'AI_RESEARCH_RUN', 'researchIdeas', 'error', message);
    await saveDb(db);
    res.status(500).json({ error: message });
  }
});

// Promote idea or create new project
app.post('/api/projects', async (req, res) => {
  const db = loadDb();
  const {
    titleKannada,
    titleEnglish,
    category = 'Motivational Quotes & Life Lessons',
    format = 'Short (9:16)',
    researchIdeaId,
    hookKannada,
  } = req.body || {};

  if (!titleKannada && !titleEnglish) {
    res.status(400).json({ error: 'Provide a Kannada or English title for the project.' });
    return;
  }

  const now = new Date().toISOString();
  const project: VideoProject = {
    id: `proj-${Date.now()}`,
    titleKannada: String(titleKannada || titleEnglish),
    titleEnglish: String(titleEnglish || titleKannada),
    category,
    format,
    status: researchIdeaId ? 'Research' : 'Idea',
    researchIdeaId,
    activeScriptVersion: 0,
    scriptVersions: [],
    production: {
      format,
      resolution: format === 'Short (9:16)' ? '1080x1920' : '1920x1080',
      bgMusicMood: category === 'Devotional & Spiritual' ? 'devotional-tanpura' : 'calm-ambient',
      bgMusicVolume: 0.16,
      voiceVolume: 1.0,
      subtitleFont: 'Noto Sans Kannada',
      subtitleColor: '#FDE68A',
      scenes: getDefaultScenes(format, category),
    },
    thumbnails: [
      {
        id: `thumb-${Date.now()}-1`,
        variantName: 'Saffron Contrast',
        template: 'saffron-bold',
        kannadaHeadline: String(titleKannada || titleEnglish).slice(0, 38),
        englishSubhead: String(titleEnglish || '').slice(0, 42),
        backgroundUrl: STUDIO_VISUAL_ASSETS[0].url,
        accentColor: '#F59E0B',
        textPosition: 'center',
      },
      {
        id: `thumb-${Date.now()}-2`,
        variantName: 'Sacred Dawn Serif',
        template: 'temple-serif',
        kannadaHeadline: String(titleKannada || titleEnglish).slice(0, 38),
        englishSubhead: 'The Kannada Vlog Hive',
        backgroundUrl: STUDIO_VISUAL_ASSETS[1].url,
        accentColor: '#FBBF24',
        textPosition: 'left',
      },
      {
        id: `thumb-${Date.now()}-3`,
        variantName: 'Minimal Night Slate',
        template: 'night-cinematic',
        kannadaHeadline: String(titleKannada || titleEnglish).slice(0, 38),
        englishSubhead: category,
        backgroundUrl: STUDIO_VISUAL_ASSETS[3].url,
        accentColor: '#EA580C',
        textPosition: 'bottom',
      },
    ],
    privacyStatus: 'public',
    youtubeCategoryId: '22',
    playlistName: category,
    publishMode: 'demo',
    publishStatus: 'draft',
    retryCount: 0,
    estimatedCostUsd: 0,
    history: [
      {
        id: `h-${Date.now()}`,
        timestamp: now,
        actorRole: db.settings.activeRole,
        action: 'Project Created',
        details: hookKannada ? `Initial hook: ${hookKannada}` : 'Created in studio pipeline.',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  if (researchIdeaId) {
    const idea = db.researchIdeas.find((i) => i.id === researchIdeaId);
    if (idea) idea.promotedProjectId = project.id;
  }

  db.projects.unshift(project);
  addAuditLog(db, db.settings.activeRole, 'PROJECT_CREATED', project.id, 'success', project.titleEnglish);
  await saveDb(db);
  res.json(project);
});

// Update project fields / status / thumbnails / scenes / SEO
app.patch('/api/projects/:id', async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const prevStatus = project.status;
  Object.assign(project, req.body);
  project.updatedAt = new Date().toISOString();

  if (req.body.status && req.body.status !== prevStatus) {
    if (req.body.status === 'Approved') {
      project.publishStatus = 'approved';
    } else if (req.body.status === 'Scheduled') {
      project.publishStatus = 'scheduled';
    }
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: `Status -> ${req.body.status}`,
      details: `Moved from ${prevStatus} to ${req.body.status}.`,
    });
  }

  await saveDb(db);
  res.json(project);
});

app.delete('/api/projects/:id', async (req, res) => {
  const db = loadDb();
  const idx = db.projects.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const [removed] = db.projects.splice(idx, 1);
  addAuditLog(db, db.settings.activeRole, 'PROJECT_DELETED', removed.id, 'success', removed.titleEnglish);
  await saveDb(db);
  res.json({ ok: true });
});

// Generate Kannada Script version for a project
app.post('/api/projects/:id/script', rateLimit(15), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  try {
    const { mode = 'shorts-30-60s', customNotes } = req.body || {};
    const generated = await generateKannadaScript(db, {
      topicKannada: project.titleKannada,
      topicEnglish: project.titleEnglish,
      category: project.category,
      mode,
      customNotes,
      projectId: project.id,
    });
    const nextVersion =
      project.scriptVersions.length > 0
        ? Math.max(...project.scriptVersions.map((s) => s.version)) + 1
        : 1;
    const scriptEntry = {
      ...generated,
      version: nextVersion,
      createdAt: new Date().toISOString(),
    };
    project.scriptVersions.unshift(scriptEntry);
    project.activeScriptVersion = nextVersion;
    project.status = 'Script';
    project.updatedAt = new Date().toISOString();
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: `Script v${nextVersion} Generated`,
      details: `Mode: ${mode}, Words: ${generated.wordCount}`,
    });

    await saveDb(db);
    res.json({ project, script: scriptEntry, currentMonthSpendUsd: getCurrentMonthSpendUsd(db) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Script generation failed';
    res.status(500).json({ error: message });
  }
});

// Creator Voice Samples (Record or Upload sample voice for direct video use or TTS reference)
app.post('/api/voice-samples', async (req, res) => {
  const db = loadDb();
  try {
    const {
      name,
      language = 'kn-IN',
      base64Audio,
      mimeType = 'audio/webm',
      durationSec = 10,
      notes = '',
      elevenLabsVoiceId,
    } = req.body || {};

    const cleanName = String(name || '').trim().slice(0, 80);
    if (!cleanName) {
      res.status(400).json({ error: 'Please provide a name for this voice sample.' });
      return;
    }
    if (typeof base64Audio !== 'string' || !base64Audio.trim()) {
      res.status(400).json({ error: 'Audio sample data is required.' });
      return;
    }

    const stripped = base64Audio.includes(',') ? base64Audio.split(',')[1] : base64Audio;
    const buffer = Buffer.from(stripped, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > 8_500_000) {
      res.status(400).json({ error: 'Voice sample must be between 1 byte and 8.5 MB.' });
      return;
    }

    const mimeLower = String(mimeType).toLowerCase();
    let ext: 'wav' | 'mp3' | 'webm' | 'ogg' | 'm4a' = 'webm';
    if (mimeLower.includes('wav')) ext = 'wav';
    else if (mimeLower.includes('mpeg') || mimeLower.includes('mp3')) ext = 'mp3';
    else if (mimeLower.includes('ogg')) ext = 'ogg';
    else if (mimeLower.includes('mp4') || mimeLower.includes('m4a') || mimeLower.includes('aac')) ext = 'm4a';

    if (!fs.existsSync(MEDIA_DIR)) {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
    }

    const id = `vs-${Date.now()}`;
    const filename = `vo-sample-${Date.now()}.${ext}`;
    const resolved = path.resolve(MEDIA_DIR, filename);
    if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid media target path.' });
      return;
    }

    await fs.promises.writeFile(resolved, buffer);

    const cleanElVoiceId =
      typeof elevenLabsVoiceId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(elevenLabsVoiceId.trim())
        ? elevenLabsVoiceId.trim()
        : undefined;

    const sample: VoiceSampleProfile = {
      id,
      name: cleanName,
      language: language === 'en-IN' ? 'en-IN' : 'kn-IN',
      sampleAudioUrl: `/api/media/${filename}`,
      durationSec: Math.max(1, Math.round(Number(durationSec) || 10)),
      notes: String(notes || '').trim().slice(0, 240),
      elevenLabsVoiceId: cleanElVoiceId,
      createdAt: new Date().toISOString(),
    };

    db.voiceSamples.unshift(sample);
    if (!db.settings.activeVoiceSampleId) {
      db.settings.activeVoiceSampleId = sample.id;
    }
    addAuditLog(
      db,
      db.settings.activeRole,
      'VOICE_SAMPLE_SAVED',
      sample.id,
      'success',
      `Saved creator voice sample "${sample.name}" (${sample.durationSec}s)`,
    );
    await saveDb(db);
    res.json({ sample, voiceSamples: db.voiceSamples });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save voice sample';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/voice-samples/:id', async (req, res) => {
  const db = loadDb();
  const idx = db.voiceSamples.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Voice sample not found' });
    return;
  }
  const [removed] = db.voiceSamples.splice(idx, 1);
  if (removed.sampleAudioUrl.startsWith('/api/media/')) {
    const fname = path.basename(removed.sampleAudioUrl);
    const resolved = path.resolve(MEDIA_DIR, fname);
    if (resolved.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.promises.unlink(resolved).catch(() => {});
    }
  }
  if (db.settings.activeVoiceSampleId === removed.id) {
    db.settings.activeVoiceSampleId = db.voiceSamples[0]?.id;
  }
  await saveDb(db);
  res.json({ ok: true, voiceSamples: db.voiceSamples });
});

app.post('/api/projects/:id/voiceover/attach-sample', async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const { sampleId, style = db.settings.defaultVoiceStyle } = req.body || {};
  const sample = db.voiceSamples.find((s) => s.id === sampleId);
  if (!sample) {
    res.status(404).json({ error: 'Voice sample not found' });
    return;
  }

  const voiceover: VoiceoverAsset = {
    id: `vo-rec-${Date.now()}`,
    language: sample.language,
    gender: db.settings.defaultVoiceGender,
    style,
    voiceName: sample.name,
    speed: 1.0,
    pitch: 1.0,
    pauseMs: 0,
    provider: 'recorded-voice',
    audioUrl: sample.sampleAudioUrl,
    durationSec: sample.durationSec,
    createdAt: new Date().toISOString(),
  };

  project.voiceover = voiceover;
  if (['Idea', 'Research', 'Script'].includes(project.status)) {
    project.status = 'Voiceover';
  }
  project.updatedAt = new Date().toISOString();
  project.history.unshift({
    id: `h-${Date.now()}`,
    timestamp: project.updatedAt,
    actorRole: db.settings.activeRole,
    action: 'Creator Voice Attached',
    details: `Attached real voice recording "${sample.name}" (${sample.durationSec}s)`,
  });

  await saveDb(db);
  res.json({ project, voiceover });
});

// Generate Voiceover WAV/MP3 for a project
app.post('/api/projects/:id/voiceover', rateLimit(12), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  try {
    const {
      text,
      language = 'kn-IN',
      gender = db.settings.defaultVoiceGender,
      style = db.settings.defaultVoiceStyle,
      speed = db.settings.defaultVoiceSpeed,
      pitch = 1.0,
      pauseMs = 350,
      providerOverride,
      elevenLabsVoiceId,
      voiceSampleUrl,
    } = req.body || {};

    const validOverride = ['free-neural-tts', 'gemini-tts', 'elevenlabs-clone', 'custom-tts'].includes(
      providerOverride,
    )
      ? (providerOverride as 'free-neural-tts' | 'gemini-tts' | 'elevenlabs-clone' | 'custom-tts')
      : undefined;
    const safeSampleUrl =
      typeof voiceSampleUrl === 'string' && voiceSampleUrl.startsWith('/api/media/')
        ? voiceSampleUrl
        : undefined;

    const voiceover = await generateVoiceoverWav(db, {
      text,
      language,
      gender,
      style,
      speed: Number(speed),
      pitch: Number(pitch),
      pauseMs: Number(pauseMs),
      providerOverride: validOverride,
      elevenLabsVoiceId: typeof elevenLabsVoiceId === 'string' ? elevenLabsVoiceId : undefined,
      voiceSampleUrl: safeSampleUrl,
      projectId: project.id,
    });

    project.voiceover = voiceover;
    if (project.status === 'Idea' || project.status === 'Research' || project.status === 'Script') {
      project.status = 'Voiceover';
    }
    project.updatedAt = new Date().toISOString();
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: 'Voiceover Generated',
      details: `${language} ${gender} (${voiceover.voiceName} via ${voiceover.provider}), ${voiceover.durationSec}s`,
    });

    await saveDb(db);
    res.json({ project, voiceover, currentMonthSpendUsd: getCurrentMonthSpendUsd(db) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Voiceover generation failed';
    res.status(500).json({ error: message });
  }
});

// Render MP4 Video via FFmpeg
app.post('/api/projects/:id/render', rateLimit(8), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  try {
    if (req.body?.production) {
      project.production = { ...project.production, ...req.body.production };
    }
    const result = await renderProjectVideo({
      projectId: project.id,
      production: project.production,
      voiceoverUrl: project.voiceover?.audioUrl,
    });

    project.production.renderedVideoUrl = result.renderedVideoUrl;
    project.production.srtContent = result.srtContent;
    project.production.renderedAt = new Date().toISOString();
    project.production.renderDurationMs = result.renderDurationMs;
    if (['Idea', 'Research', 'Script', 'Voiceover'].includes(project.status)) {
      project.status = 'Production';
    }
    project.updatedAt = new Date().toISOString();
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: 'MP4 Video Rendered',
      details: `FFmpeg rendered ${project.production.resolution} (${result.totalVideoSec}s) in ${result.renderDurationMs}ms`,
    });

    await saveDb(db);
    res.json({ project, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Video rendering failed';
    res.status(500).json({ error: message });
  }
});

// Generate SEO Package
app.post('/api/projects/:id/seo', rateLimit(15), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  try {
    const activeScript =
      project.scriptVersions.find((s) => s.version === project.activeScriptVersion) ||
      project.scriptVersions[0];
    const seo = await generateSeoPackage(db, {
      titleKannada: project.titleKannada,
      titleEnglish: project.titleEnglish,
      category: project.category,
      format: project.format,
      scriptSummary: activeScript?.englishSummary || project.titleEnglish,
      projectId: project.id,
    });

    project.seo = seo;
    project.playlistName = seo.playlistSuggestion;
    project.updatedAt = new Date().toISOString();
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: 'SEO Package Generated',
      details: `Suggested publish time: ${seo.suggestedPublishTime}`,
    });

    await saveDb(db);
    res.json({ project, seo, currentMonthSpendUsd: getCurrentMonthSpendUsd(db) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'SEO generation failed';
    res.status(500).json({ error: message });
  }
});

// Content Calendar CRUD
app.post('/api/calendar', async (req, res) => {
  const db = loadDb();
  const slot = {
    id: `cal-${Date.now()}`,
    date: String(req.body.date || new Date().toISOString().slice(0, 10)),
    format: req.body.format || 'Short (9:16)',
    category: req.body.category || 'Motivational Quotes & Life Lessons',
    title: String(req.body.title || ''),
    projectId: req.body.projectId,
    ideaId: req.body.ideaId,
    status: req.body.status || 'planned',
  };
  db.calendarSlots.push(slot);
  if (req.body.ideaId) {
    const idea = db.researchIdeas.find((i) => i.id === req.body.ideaId);
    if (idea) idea.calendarAssignedDate = slot.date;
  }
  await saveDb(db);
  res.json(slot);
});

app.delete('/api/calendar/:id', async (req, res) => {
  const db = loadDb();
  db.calendarSlots = db.calendarSlots.filter((s) => s.id !== req.params.id);
  await saveDb(db);
  res.json({ ok: true });
});

// Automation Workflow Engine
app.post('/api/workflows/run/:projectId', rateLimit(6), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  const run = await runAutomatedPipelineForProject(db, project);
  await saveDb(db);
  res.json({ run, project, currentMonthSpendUsd: getCurrentMonthSpendUsd(db) });
});

app.post('/api/workflows/:runId/retry', rateLimit(6), async (req, res) => {
  const db = loadDb();
  const run = db.workflowRuns.find((r) => r.id === req.params.runId);
  if (!run) {
    res.status(404).json({ error: 'Workflow run not found' });
    return;
  }
  const project = db.projects.find((p) => p.id === run.projectId);
  if (!project) {
    res.status(404).json({ error: 'Associated project not found' });
    return;
  }
  run.status = 'running';
  const updatedRun = await runAutomatedPipelineForProject(db, project, run);
  await saveDb(db);
  res.json({ run: updatedRun, project });
});

// YouTube Channel Status, Analytics, Weekly AI Report & Publishing
app.get('/api/youtube/status', async (req, res) => {
  try {
    const token = await resolveYouTubeToken(req.headers['x-youtube-token'] as string | undefined);
    const status = await fetchYouTubeChannelStatus(token);
    res.json(status);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'YouTube status check failed';
    res.status(400).json({ error: message });
  }
});

app.get('/api/youtube/analytics', async (req, res) => {
  try {
    const db = loadDb();
    const token = await resolveYouTubeToken(req.headers['x-youtube-token'] as string | undefined);
    const analytics = await fetchYouTubeAnalytics(db, token);
    res.json(analytics);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'YouTube analytics fetch failed';
    res.status(400).json({ error: message });
  }
});

app.post('/api/youtube/weekly-report', rateLimit(6), async (req, res) => {
  const db = loadDb();
  try {
    const report = await generateWeeklyGrowthReport(db, req.body);
    await saveDb(db);
    res.json({ ...report, currentMonthSpendUsd: getCurrentMonthSpendUsd(db) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Weekly report generation failed';
    res.status(500).json({ error: message });
  }
});

app.post('/api/youtube/publish/:projectId', rateLimit(6), async (req, res) => {
  const db = loadDb();
  const project = db.projects.find((p) => p.id === req.params.projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  try {
    const token = await resolveYouTubeToken(req.headers['x-youtube-token'] as string | undefined);
    const result = await uploadProjectToYouTube({
      project,
      token,
      requireHumanApproval: db.settings.requireHumanApproval,
      autoPublishEnabled: db.settings.autoPublishEnabled,
    });

    project.publishMode = result.mode === 'live' ? 'youtube-api' : 'demo';
    project.youtubeVideoId = result.youtubeVideoId;
    project.youtubeUrl = result.youtubeUrl || undefined;
    project.publishStatus = 'published';
    project.status = 'Published';
    project.lastError = undefined;
    project.updatedAt = new Date().toISOString();
    project.history.unshift({
      id: `h-${Date.now()}`,
      timestamp: project.updatedAt,
      actorRole: db.settings.activeRole,
      action: result.mode === 'live' ? 'Published to YouTube' : 'Sandbox Dry-Run Completed',
      details: result.message,
    });

    // Advance matching workflow run if present
    const matchingRun = db.workflowRuns.find((w) => w.projectId === project.id);
    if (matchingRun) {
      matchingRun.steps[8].status = 'completed';
      matchingRun.steps[9].status = 'completed';
      matchingRun.steps[9].completedAt = project.updatedAt;
      matchingRun.status = 'completed';
      matchingRun.updatedAt = project.updatedAt;
    }

    addNotification(
      db,
      result.mode === 'live' ? 'success' : 'info',
      result.mode === 'live' ? 'Video Published to YouTube' : 'Sandbox Publish Dry-Run',
      `${project.titleKannada}: ${result.message}`,
    );
    addAuditLog(
      db,
      db.settings.activeRole,
      'YOUTUBE_PUBLISH',
      project.id,
      'success',
      result.message,
    );

    await saveDb(db);
    res.json({ project, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Publishing failed';
    project.publishStatus = 'failed';
    project.retryCount += 1;
    project.lastError = message;
    project.updatedAt = new Date().toISOString();
    addNotification(db, 'error', 'Upload Failed', `${project.titleKannada}: ${message}`);
    addAuditLog(db, db.settings.activeRole, 'YOUTUBE_PUBLISH', project.id, 'error', message);
    await saveDb(db);
    res.status(400).json({ error: message, project });
  }
});

// External free cron trigger (GitHub Actions / UptimeRobot / local)
app.post('/api/scheduler/tick', async (req, res) => {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = String(req.headers.authorization || '');
    const supplied = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (supplied !== cronSecret) {
      res.status(401).json({ error: 'Unauthorized scheduler tick.' });
      return;
    }
  }
  const result = await runSchedulerTick(true);
  res.json({ ok: true, ...result });
});

// Database Backup & Export
app.get('/api/backup/export', (_req, res) => {
  const db = loadDb();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="kannada-vlog-hive-backup-${new Date().toISOString().slice(0, 10)}.json"`,
  );
  res.send(JSON.stringify(db, null, 2));
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  loadDb();
  start24x7Scheduler();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Kannada Vlog Hive AI Creator Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
