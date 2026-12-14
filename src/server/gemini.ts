import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { synthesizeFreeKannadaTts } from './freeTts.ts';
import { MEDIA_DIR, addCostLog, getCurrentMonthSpendUsd } from './store.ts';
import type {
  AppDatabase,
  ContentCategory,
  ResearchIdea,
  ScriptMode,
  ScriptVersion,
  SeoPackage,
  VideoFormat,
  VoiceoverAsset,
} from './types.ts';

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
  }
  return key;
}

let sharedAi: GoogleGenAI | null = null;
let sharedTtsAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return sharedAi;
}

function getTtsAi(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!sharedTtsAi) {
    sharedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return sharedTtsAi;
}

function assertWithinBudget(db: AppDatabase, estimatedOpUsd: number) {
  const spent = getCurrentMonthSpendUsd(db);
  if (db.settings.monthlyBudgetUsd > 0 && spent + estimatedOpUsd > db.settings.monthlyBudgetUsd) {
    throw new Error(
      `Monthly AI budget cap ($${db.settings.monthlyBudgetUsd.toFixed(2)}) reached. Current spend: $${spent.toFixed(4)}. Increase cap in Settings to continue.`,
    );
  }
}

function estimateCostUsd(model: string, inputChars: number, outputChars: number): number {
  const approxTokens = Math.ceil((inputChars + outputChars) / 4);
  if (model.includes('lite')) return Number(((approxTokens / 1_000_000) * 0.15).toFixed(6));
  if (model.includes('tts')) return Number(((inputChars / 1000) * 0.004).toFixed(6));
  return Number(((approxTokens / 1_000_000) * 0.35).toFixed(6));
}

export async function researchDailyIdeas(
  db: AppDatabase,
  focusCategory?: ContentCategory | 'All',
  preferredFormat?: VideoFormat | 'Mixed',
): Promise<{ ideas: ResearchIdea[]; groundingSources: { title: string; uri: string }[] }> {
  const ai = getAi();
  const model = db.settings.llmProvider || 'gemini-4-hydrogen';
  assertWithinBudget(db, 0.005);

  const existingTitles = [
    ...db.projects.map((p) => `${p.titleKannada} (${p.titleEnglish})`),
    ...db.researchIdeas.slice(0, 20).map((i) => `${i.titleKannada} (${i.titleEnglish})`),
  ].join('\n- ');

  // Step 1: Search-grounded discovery (never fabricates stats)
  let groundedBrief = '';
  let groundingSources: { title: string; uri: string }[] = [];

  try {
    const searchResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Search for current trending topics, popular search queries, and audience interests in Kannada for:\n` +
        `1. Kannada motivational quotes and life lessons\n` +
        `2. Kannada devotional and spiritual stories (Dharmasthala, Hanuman, Shiva, Subramanya, Karnataka festivals/traditions)\n` +
        `3. Emotional Kannada family/village storytelling and positive thinking\n` +
        `Focus category: ${focusCategory || 'All'}\n` +
        `Summarize real observed themes, search phrasing in Kannada/English, and content gaps on YouTube. Do NOT invent view counts or fake analytics.`,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    groundedBrief = searchResp.text ?? '';
    const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    groundingSources = chunks
      .map((c: any) => (c?.web?.uri ? { title: c.web.title || c.web.uri, uri: c.web.uri } : null))
      .filter((x: any): x is { title: string; uri: string } => Boolean(x))
      .slice(0, 8);
  } catch (err) {
    console.warn('Search grounding skipped or unavailable, continuing with model knowledge:', err);
  }

  // Step 2: Structured 10-idea generation avoiding duplicates
  const prompt =
    `You are the Head of Content Strategy for "The Kannada Vlog Hive", a faceless Kannada YouTube channel.\n` +
    `Target audience: Kannada-speaking middle-class families, young adults, students, and spiritually inclined viewers.\n` +
    `Primary categories:\n` +
    `- Motivational Quotes & Life Lessons\n` +
    `- Devotional & Spiritual\n` +
    `- Emotional & Inspirational Storytelling\n` +
    `- Original Kannada Stories\n` +
    `- Personal Development & Positive Thinking\n\n` +
    `Focus filter: ${focusCategory || 'All'} | Preferred format: ${preferredFormat || 'Mixed'}\n` +
    (groundedBrief ? `Grounded web research context:\n${groundedBrief}\n\n` : '') +
    `EXISTING TOPICS TO AVOID REPEATING:\n- ${existingTitles || 'None yet'}\n\n` +
    `Generate EXACTLY 10 original, distinct Kannada content ideas for today.\n` +
    `IMPORTANT RULES:\n` +
    `- Never fabricate real YouTube view counts, subscriber numbers, or fake competitor statistics.\n` +
    `- Scores (relevanceScore, audienceInterestScore, opportunityScore from 1-100) represent editorial opportunity estimates based on topic clarity and competition gap.\n` +
    `- Write natural, idiomatic Kannada for titleKannada and suggestedHookKannada.`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            titleKannada: { type: Type.STRING },
            titleEnglish: { type: Type.STRING },
            category: { type: Type.STRING },
            format: { type: Type.STRING },
            rationale: { type: Type.STRING },
            targetKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            competitionLevel: { type: Type.STRING },
            relevanceScore: { type: Type.INTEGER },
            audienceInterestScore: { type: Type.INTEGER },
            opportunityScore: { type: Type.INTEGER },
            gapAnalysis: { type: Type.STRING },
            suggestedHookKannada: { type: Type.STRING },
          },
          required: [
            'titleKannada',
            'titleEnglish',
            'category',
            'format',
            'rationale',
            'targetKeywords',
            'competitionLevel',
            'relevanceScore',
            'audienceInterestScore',
            'opportunityScore',
            'gapAnalysis',
            'suggestedHookKannada',
          ],
        },
      },
    },
  });

  const rawText = (response.text ?? '[]').trim();
  const parsed = JSON.parse(rawText) as Array<any>;
  const today = new Date().toISOString().slice(0, 10);

  const validCategories: ContentCategory[] = [
    'Motivational Quotes & Life Lessons',
    'Devotional & Spiritual',
    'Emotional & Inspirational Storytelling',
    'Original Kannada Stories',
    'Personal Development & Positive Thinking',
  ];

  const ideas: ResearchIdea[] = parsed.slice(0, 10).map((item, idx) => {
    const matchedCategory =
      validCategories.find((c) => c.toLowerCase() === String(item.category).toLowerCase()) ||
      validCategories[idx % validCategories.length];
    const fmt: VideoFormat = String(item.format).toLowerCase().includes('long')
      ? 'Long-Form (16:9)'
      : 'Short (9:16)';
    const comp = ['Low', 'Medium', 'High'].includes(item.competitionLevel)
      ? (item.competitionLevel as 'Low' | 'Medium' | 'High')
      : 'Medium';

    return {
      id: `idea-${Date.now()}-${idx}`,
      titleKannada: String(item.titleKannada || ''),
      titleEnglish: String(item.titleEnglish || ''),
      category: matchedCategory,
      format: fmt,
      rationale: String(item.rationale || ''),
      targetKeywords: Array.isArray(item.targetKeywords) ? item.targetKeywords.map(String) : [],
      competitionLevel: comp,
      relevanceScore: Math.max(1, Math.min(100, Number(item.relevanceScore) || 80)),
      audienceInterestScore: Math.max(1, Math.min(100, Number(item.audienceInterestScore) || 80)),
      opportunityScore: Math.max(1, Math.min(100, Number(item.opportunityScore) || 80)),
      gapAnalysis: String(item.gapAnalysis || ''),
      suggestedHookKannada: String(item.suggestedHookKannada || ''),
      groundingSources,
      dateAdded: today,
    };
  });

  addCostLog(db, {
    provider: model,
    operation: 'Daily 10-Idea Kannada Research',
    tier: db.settings.providerTier,
    estimatedUsd: estimateCostUsd(model, prompt.length, rawText.length),
  });

  return { ideas, groundingSources };
}

export async function generateKannadaScript(
  db: AppDatabase,
  params: {
    topicKannada: string;
    topicEnglish: string;
    category: ContentCategory;
    mode: ScriptMode;
    customNotes?: string;
    projectId?: string;
  },
): Promise<Omit<ScriptVersion, 'version' | 'createdAt'>> {
  const ai = getAi();
  const model = db.settings.llmProvider || 'gemini-4-hydrogen';
  assertWithinBudget(db, 0.004);

  const durationMap: Record<ScriptMode, { targetSec: number; desc: string }> = {
    'motivational-quote': {
      targetSec: 25,
      desc: 'Original Kannada motivational quote (3–4 impactful, poetic lines) with crisp reflection',
    },
    'shorts-30-60s': {
      targetSec: 45,
      desc: '30–60 second YouTube Shorts script (~80–120 Kannada words) with an instant 3-second hook',
    },
    'storytelling-3-5m': {
      targetSec: 240,
      desc: '3–5 minute storytelling script (~380–550 Kannada words) with vivid characters, conflict, and moral',
    },
    'longform-8-15m': {
      targetSec: 540,
      desc: '8–15 minute deep long-form script (~900–1300 Kannada words) divided into clear narrative chapters',
    },
    'devotional-narrative': {
      targetSec: 300,
      desc: 'Devotional storytelling and spiritual explanation grounded in respectful Karnataka cultural values',
    },
    'emotional-inspirational': {
      targetSec: 240,
      desc: 'Emotional and inspirational middle-class family / life lesson narrative in natural spoken Kannada',
    },
  };

  const spec = durationMap[params.mode];
  const prompt =
    `Write an original Kannada YouTube script for "The Kannada Vlog Hive".\n` +
    `Topic (Kannada): ${params.topicKannada}\n` +
    `Topic (English): ${params.topicEnglish}\n` +
    `Category: ${params.category}\n` +
    `Format Specification: ${spec.desc}\n` +
    (params.customNotes ? `Creator Notes: ${params.customNotes}\n` : '') +
    `\nSTRICT QUALITY REQUIREMENTS:\n` +
    `1. Natural Kannada grammar, warm everyday spoken-plus-literary cadence, zero awkward machine-translation phrasing.\n` +
    `2. Completely original—do NOT copy famous speeches, copyrighted books, or fabricate attributed quotes from real figures unless clearly framed as traditional wisdom.\n` +
    `3. Must contain: strong opening hook (hookKannada), engaging narrative/lesson body (bodyKannada), meaningful takeaway (moralKannada), respectful closing CTA for The Kannada Vlog Hive (ctaKannada).\n` +
    `4. Include 3–5 pronunciationNotes helping a voiceover artist or TTS engine with tricky Kannada/Sanskrit compound words and pause cues.\n` +
    `5. Provide a concise English summary (englishSummary).`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hookKannada: { type: Type.STRING },
          bodyKannada: { type: Type.STRING },
          moralKannada: { type: Type.STRING },
          ctaKannada: { type: Type.STRING },
          pronunciationNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
          englishSummary: { type: Type.STRING },
        },
        required: [
          'hookKannada',
          'bodyKannada',
          'moralKannada',
          'ctaKannada',
          'pronunciationNotes',
          'englishSummary',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);
  const fullKannada = `${parsed.hookKannada || ''} ${parsed.bodyKannada || ''} ${parsed.moralKannada || ''} ${parsed.ctaKannada || ''}`;
  const wordCount = fullKannada.trim().split(/\s+/).filter(Boolean).length;

  addCostLog(db, {
    provider: model,
    operation: `Script Generation (${params.mode})`,
    tier: db.settings.providerTier,
    estimatedUsd: estimateCostUsd(model, prompt.length, rawText.length),
    projectId: params.projectId,
  });

  return {
    mode: params.mode,
    hookKannada: String(parsed.hookKannada || ''),
    bodyKannada: String(parsed.bodyKannada || ''),
    moralKannada: String(parsed.moralKannada || ''),
    ctaKannada: String(parsed.ctaKannada || ''),
    pronunciationNotes: Array.isArray(parsed.pronunciationNotes)
      ? parsed.pronunciationNotes.map(String)
      : [],
    englishSummary: String(parsed.englishSummary || ''),
    durationTargetSec: spec.targetSec,
    wordCount,
    modelUsed: model,
  };
}

export async function generateSeoPackage(
  db: AppDatabase,
  params: {
    titleKannada: string;
    titleEnglish: string;
    category: ContentCategory;
    format: VideoFormat;
    scriptSummary: string;
    projectId?: string;
  },
): Promise<SeoPackage> {
  const ai = getAi();
  const model = db.settings.llmProvider || 'gemini-4-hydrogen';
  assertWithinBudget(db, 0.002);

  const prompt =
    `Generate a genuine, high-retention YouTube SEO package (no spammy keyword stuffing or deceptive clickbait) for "The Kannada Vlog Hive".\n` +
    `Title (Kannada): ${params.titleKannada}\n` +
    `Title (English): ${params.titleEnglish}\n` +
    `Category: ${params.category}\n` +
    `Format: ${params.format}\n` +
    `Summary: ${params.scriptSummary}\n\n` +
    `Include Kannada + English titles, bilingual description, 5-7 relevant hashtags, 10-15 YouTube search tags, playlist suggestion, engaging pinned comment in Kannada, crisp 3-5 word Kannada thumbnail text, and suggested IST publishing time with rationale.`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          kannadaTitle: { type: Type.STRING },
          englishTitle: { type: Type.STRING },
          description: { type: Type.STRING },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          playlistSuggestion: { type: Type.STRING },
          pinnedComment: { type: Type.STRING },
          thumbnailText: { type: Type.STRING },
          suggestedPublishTime: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: [
          'kannadaTitle',
          'englishTitle',
          'description',
          'hashtags',
          'tags',
          'playlistSuggestion',
          'pinnedComment',
          'thumbnailText',
          'suggestedPublishTime',
          'rationale',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);

  addCostLog(db, {
    provider: model,
    operation: 'YouTube SEO Package',
    tier: db.settings.providerTier,
    estimatedUsd: estimateCostUsd(model, prompt.length, rawText.length),
    projectId: params.projectId,
  });

  return {
    kannadaTitle: String(parsed.kannadaTitle || params.titleKannada),
    englishTitle: String(parsed.englishTitle || params.titleEnglish),
    description: String(parsed.description || ''),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.map(String) : [],
    tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
    playlistSuggestion: String(parsed.playlistSuggestion || params.category),
    pinnedComment: String(parsed.pinnedComment || ''),
    thumbnailText: String(parsed.thumbnailText || ''),
    suggestedPublishTime: String(parsed.suggestedPublishTime || '07:00 IST'),
    rationale: String(parsed.rationale || ''),
  };
}

export async function generateVoiceoverWav(
  db: AppDatabase,
  params: {
    text: string;
    language: 'kn-IN' | 'en-IN';
    gender: 'female' | 'male';
    style: 'motivational' | 'devotional' | 'emotional' | 'calm';
    speed: number;
    pitch: number;
    pauseMs: number;
    providerOverride?: 'free-neural-tts' | 'gemini-tts' | 'elevenlabs-clone' | 'custom-tts';
    elevenLabsVoiceId?: string;
    voiceSampleUrl?: string;
    projectId?: string;
  },
): Promise<VoiceoverAsset> {
  const clippedText = params.text.trim().slice(0, 3500);
  if (!clippedText) {
    throw new Error('Voiceover script text cannot be empty.');
  }

  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }

  const chosenProvider =
    params.providerOverride ||
    (db.settings.ttsProvider === 'elevenlabs-clone'
      ? 'elevenlabs-clone'
      : db.settings.ttsProvider === 'custom-tts'
        ? 'custom-tts'
        : db.settings.ttsProvider === 'gemini-3.8-flash-lite-tts'
          ? 'gemini-tts'
          : 'free-neural-tts');

  // 0. 100% Free Neural Kannada TTS (msedge-tts + Google TTS fallback, $0.00, no API key)
  if (chosenProvider === 'free-neural-tts') {
    const freeRes = await synthesizeFreeKannadaTts({
      text: clippedText,
      language: params.language,
      gender: params.gender,
      speed: params.speed,
      pitch: params.pitch,
    });

    addCostLog(db, {
      provider: 'free-neural-tts',
      operation: `${freeRes.engineLabel} (${params.language})`,
      tier: 'free',
      estimatedUsd: 0,
      projectId: params.projectId,
    });

    return {
      id: freeRes.filename.replace(/\.mp3$/, ''),
      language: params.language,
      gender: params.gender,
      style: params.style,
      voiceName: freeRes.voiceName,
      speed: params.speed,
      pitch: params.pitch,
      pauseMs: params.pauseMs,
      provider: 'free-neural-tts',
      audioUrl: `/api/media/${freeRes.filename}`,
      durationSec: freeRes.durationSec,
      createdAt: new Date().toISOString(),
    };
  }

  // 1. ElevenLabs Voice Clone Provider (Server-side ELEVENLABS_API_KEY)
  if (chosenProvider === 'elevenlabs-clone') {
    const elKey = process.env.ELEVENLABS_API_KEY?.trim();
    const voiceId = (params.elevenLabsVoiceId || db.settings.elevenLabsVoiceId || process.env.ELEVENLABS_VOICE_ID || '').trim();
    if (!elKey) {
      throw new Error('ELEVENLABS_API_KEY is not configured in server secrets (.env).');
    }
    if (!voiceId || !/^[a-zA-Z0-9_-]{6,64}$/.test(voiceId)) {
      throw new Error('Enter a valid ElevenLabs Voice ID (from your cloned voice profile) before synthesizing.');
    }
    assertWithinBudget(db, 0.05);

    const elRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'xi-api-key': elKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: clippedText,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: params.style === 'devotional' || params.style === 'calm' ? 0.65 : 0.45,
          similarity_boost: 0.85,
          speed: Math.max(0.7, Math.min(1.2, params.speed)),
        },
      }),
    });

    if (!elRes.ok) {
      const errText = await elRes.text();
      throw new Error(`ElevenLabs TTS failed (${elRes.status}): ${errText.slice(0, 220)}`);
    }

    const arrayBuf = await elRes.arrayBuffer();
    const id = `vo-el-${Date.now()}`;
    const filename = `${id}.mp3`;
    await fs.promises.writeFile(path.resolve(MEDIA_DIR, filename), Buffer.from(arrayBuf));
    const wordEst = Math.max(2, Math.round((clippedText.split(/\s+/).length / 2.2) / params.speed));

    addCostLog(db, {
      provider: 'elevenlabs-clone',
      operation: `Cloned Voice Synthesis (${params.language})`,
      tier: 'premium',
      estimatedUsd: Number(((clippedText.length / 1000) * 0.18).toFixed(5)),
      projectId: params.projectId,
    });

    return {
      id,
      language: params.language,
      gender: params.gender,
      style: params.style,
      voiceName: `Clone:${voiceId.slice(0, 8)}`,
      speed: params.speed,
      pitch: params.pitch,
      pauseMs: params.pauseMs,
      provider: 'elevenlabs-clone',
      audioUrl: `/api/media/${filename}`,
      durationSec: wordEst,
      createdAt: new Date().toISOString(),
    };
  }

  // 2. Custom Self-Hosted Open-Source Voice Clone Endpoint (Server-only CUSTOM_TTS_URL env var)
  if (chosenProvider === 'custom-tts') {
    const customUrl = process.env.CUSTOM_TTS_URL?.trim();
    if (!customUrl) {
      throw new Error(
        'CUSTOM_TTS_URL is not configured in server secrets (.env). Point it to your self-hosted Indic-TTS / XTTS-v2 / F5-TTS server.',
      );
    }
    const parsedUrl = new URL(customUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('CUSTOM_TTS_URL must use http or https.');
    }

    let sampleReferenceBase64: string | null = null;
    if (params.voiceSampleUrl && params.voiceSampleUrl.startsWith('/api/media/')) {
      const refPath = path.resolve(MEDIA_DIR, path.basename(params.voiceSampleUrl));
      if (refPath.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(refPath)) {
        const refBuf = await fs.promises.readFile(refPath);
        sampleReferenceBase64 = refBuf.toString('base64');
      }
    }

    const customRes = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clippedText,
        language: params.language,
        speed: params.speed,
        sampleReferenceUrl: params.voiceSampleUrl || null,
        sampleReferenceBase64,
      }),
    });

    if (!customRes.ok) {
      const errText = await customRes.text();
      throw new Error(`Custom TTS endpoint failed (${customRes.status}): ${errText.slice(0, 200)}`);
    }

    const buf = Buffer.from(await customRes.arrayBuffer());
    const id = `vo-custom-${Date.now()}`;
    const filename = `${id}.wav`;
    await fs.promises.writeFile(path.resolve(MEDIA_DIR, filename), buf);
    const wordEst = Math.max(2, Math.round((clippedText.split(/\s+/).length / 2.2) / params.speed));

    addCostLog(db, {
      provider: 'custom-tts',
      operation: `Self-Hosted Voice Clone (${params.language})`,
      tier: 'free',
      estimatedUsd: 0,
      projectId: params.projectId,
    });

    return {
      id,
      language: params.language,
      gender: params.gender,
      style: params.style,
      voiceName: 'Self-Hosted Clone',
      speed: params.speed,
      pitch: params.pitch,
      pauseMs: params.pauseMs,
      provider: 'custom-tts',
      audioUrl: `/api/media/${filename}`,
      durationSec: wordEst,
      createdAt: new Date().toISOString(),
    };
  }

  // 3. Default: Gemini TTS (gemini-3.8-flash-lite-tts)
  const ttsAi = getTtsAi();
  assertWithinBudget(db, 0.01);

  const safeVoice =
    params.gender === 'female'
      ? params.style === 'emotional'
        ? 'Zephyr'
        : 'Kore'
      : params.style === 'motivational'
        ? 'Fenrir'
        : 'Charon';

  const paceNote =
    params.speed < 0.9 ? 'slow and deliberate pace' : params.speed > 1.1 ? 'energetic brisk pace' : 'natural steady pace';
  const styleDesc =
    `${params.language === 'kn-IN' ? 'Natural native Kannada narrator' : 'Warm Indian English narrator'}, ` +
    `${params.style} tone, ${paceNote}, gentle ${params.pauseMs}ms pauses between sentences.`;

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: clippedText,
            speechMetadata: {
              style: styleDesc,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Gemini TTS did not return audio data. Try a shorter excerpt or verify your API key.');
  }

  const id = `vo-${Date.now()}`;
  const filename = `${id}.wav`;
  const filePath = path.resolve(MEDIA_DIR, filename);
  const wavBuffer = Buffer.from(base64Audio, 'base64');
  await fs.promises.writeFile(filePath, wavBuffer);

  const dataBytes = Math.max(0, wavBuffer.length - 44);
  const durationSec = Math.max(1, Math.round((dataBytes / 48000) * 10) / 10);

  addCostLog(db, {
    provider: 'gemini-3.8-flash-lite-tts',
    operation: `Voiceover Synthesis (${params.language}, ${params.gender})`,
    tier: db.settings.providerTier,
    estimatedUsd: estimateCostUsd('tts', clippedText.length, 0),
    projectId: params.projectId,
  });

  return {
    id,
    language: params.language,
    gender: params.gender,
    style: params.style,
    voiceName: safeVoice,
    speed: params.speed,
    pitch: params.pitch,
    pauseMs: params.pauseMs,
    provider: 'gemini-tts',
    audioUrl: `/api/media/${filename}`,
    durationSec,
    createdAt: new Date().toISOString(),
  };
}

export async function generateWeeklyGrowthReport(
  db: AppDatabase,
  analyticsSnapshot: {
    mode: 'live' | 'demo';
    totalViews: number;
    subscribersGained: number;
    avgRetentionPct: number;
    ctrPct: number;
    topTopics: string[];
    underperformingTopics: string[];
  },
): Promise<{
  summary: string;
  keyWins: string[];
  retentionFixes: string[];
  nextWeekTopicsKannada: string[];
  dataDisclaimer: string;
}> {
  const ai = getAi();
  const model = db.settings.llmProvider || 'gemini-4-hydrogen';
  assertWithinBudget(db, 0.003);

  const prompt =
    `Act as a YouTube Growth Strategist for "The Kannada Vlog Hive".\n` +
    `Data source mode: ${analyticsSnapshot.mode === 'live' ? 'LIVE YouTube Analytics API' : 'DEMO / SANDBOX BASELINE (not connected to live OAuth)'}.\n` +
    `Metrics: Views=${analyticsSnapshot.totalViews}, Subscribers Gained=${analyticsSnapshot.subscribersGained}, Avg Retention=${analyticsSnapshot.avgRetentionPct}%, CTR=${analyticsSnapshot.ctrPct}%.\n` +
    `Top topics: ${analyticsSnapshot.topTopics.join(', ') || 'None'}\n` +
    `Underperforming topics: ${analyticsSnapshot.underperformingTopics.join(', ') || 'None'}\n\n` +
    `Provide practical, non-hyped recommendations for next week's Kannada Shorts & Long-Form strategy.`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          keyWins: { type: Type.ARRAY, items: { type: Type.STRING } },
          retentionFixes: { type: Type.ARRAY, items: { type: Type.STRING } },
          nextWeekTopicsKannada: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['summary', 'keyWins', 'retentionFixes', 'nextWeekTopicsKannada'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);

  addCostLog(db, {
    provider: model,
    operation: 'Weekly AI Growth Report',
    tier: db.settings.providerTier,
    estimatedUsd: estimateCostUsd(model, prompt.length, rawText.length),
  });

  return {
    summary: String(parsed.summary || ''),
    keyWins: Array.isArray(parsed.keyWins) ? parsed.keyWins.map(String) : [],
    retentionFixes: Array.isArray(parsed.retentionFixes) ? parsed.retentionFixes.map(String) : [],
    nextWeekTopicsKannada: Array.isArray(parsed.nextWeekTopicsKannada)
      ? parsed.nextWeekTopicsKannada.map(String)
      : [],
    dataDisclaimer:
      analyticsSnapshot.mode === 'live'
        ? 'Generated from live YouTube Analytics API data.'
        : 'AI recommendations based on Demo/Sandbox metrics. Connect YouTube OAuth for live channel diagnostics.',
  };
}
