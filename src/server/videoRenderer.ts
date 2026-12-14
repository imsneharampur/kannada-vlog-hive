import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { MEDIA_DIR } from './store.ts';
import type { ProductionAsset, VideoScene } from './types.ts';

const execFileAsync = promisify(execFile);

const ASSETS_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

function resolveSafeVisualPath(visualUrl: string): string {
  // Accept paths from /src/assets/images/... or /api/media/...
  if (visualUrl.startsWith('/src/assets/images/')) {
    const fileName = path.basename(visualUrl);
    const resolved = path.resolve(ASSETS_IMAGES_DIR, fileName);
    if (resolved.startsWith(ASSETS_IMAGES_DIR + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  if (visualUrl.startsWith('/api/media/')) {
    const fileName = path.basename(visualUrl);
    const resolved = path.resolve(MEDIA_DIR, fileName);
    if (resolved.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  // Safe default fallback to generated studio asset
  const fallback = path.resolve(ASSETS_IMAGES_DIR, 'kannada_motivational_sunrise_1797242312096.jpg');
  if (fs.existsSync(fallback)) return fallback;
  throw new Error(`Visual asset not found on disk: ${visualUrl}`);
}

function resolveSafeAudioPath(audioUrl?: string): string | null {
  if (!audioUrl || !audioUrl.startsWith('/api/media/')) return null;
  const fileName = path.basename(audioUrl);
  const resolved = path.resolve(MEDIA_DIR, fileName);
  if (resolved.startsWith(MEDIA_DIR + path.sep) && fs.existsSync(resolved)) {
    return resolved;
  }
  return null;
}

function formatAssTime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function formatSrtTime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, '\\N');
}

export function buildSrtContent(scenes: VideoScene[]): string {
  let cursor = 0;
  return scenes
    .map((scene, index) => {
      const start = cursor;
      const end = cursor + Math.max(1, scene.durationSec);
      cursor = end;
      return `${index + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${scene.captionKannada}\n${scene.captionEnglish ? `(${scene.captionEnglish})` : ''}\n`;
    })
    .join('\n');
}

function buildAssContent(
  scenes: VideoScene[],
  width: number,
  height: number,
  fontName: string,
): string {
  const isVertical = height > width;
  const fontSize = isVertical ? 48 : 42;
  const marginV = isVertical ? 250 : 85;
  const marginH = isVertical ? 70 : 120;

  let cursor = 0;
  const events = scenes
    .map((scene) => {
      const start = cursor;
      const end = cursor + Math.max(1, scene.durationSec);
      cursor = end;
      const text = escapeAssText(scene.captionKannada);
      return `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,${text}`;
    })
    .join('\n');

  return `[Script Info]
Title: The Kannada Vlog Hive Subtitles
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${fontName},${fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&H99000000,-1,0,0,0,100,100,0,0,3,12,0,2,${marginH},${marginH},${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events}
`;
}

export async function renderProjectVideo(params: {
  projectId: string;
  production: ProductionAsset;
  voiceoverUrl?: string;
}): Promise<{
  renderedVideoUrl: string;
  srtContent: string;
  renderDurationMs: number;
  totalVideoSec: number;
}> {
  const startedAt = Date.now();
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }

  const scenes = params.production.scenes;
  if (!scenes || scenes.length === 0) {
    throw new Error('At least one visual scene is required to render a video.');
  }

  const isVertical = params.production.format === 'Short (9:16)';
  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const totalVideoSec = scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);

  const srtContent = buildSrtContent(scenes);
  const assFilename = `sub-${params.projectId}-${Date.now()}.ass`;
  const assPath = path.resolve(MEDIA_DIR, assFilename);
  await fs.promises.writeFile(
    assPath,
    buildAssContent(scenes, width, height, params.production.subtitleFont || 'Noto Sans Kannada'),
    'utf-8',
  );

  const outputFilename = `video-${params.projectId}-${Date.now()}.mp4`;
  const outputPath = path.resolve(MEDIA_DIR, outputFilename);

  const args: string[] = ['-y'];
  const filterParts: string[] = [];

  scenes.forEach((scene, idx) => {
    const imgPath = resolveSafeVisualPath(scene.visualAssetUrl);
    const dur = Math.max(1, scene.durationSec);
    args.push('-loop', '1', '-t', String(dur), '-i', imgPath);
    // Clean scale + crop + smooth fade transition + slight contrast for readable Kannada subtitles
    const fadeOutStart = Math.max(0.2, dur - 0.35).toFixed(2);
    filterParts.push(
      `[${idx}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=30,eq=brightness=-0.04:contrast=1.05,fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.35[v${idx}]`,
    );
  });

  const concatInputs = scenes.map((_, idx) => `[v${idx}]`).join('');
  // Escape assPath safely for ffmpeg ass filter (relative from MEDIA_DIR or escaped colon/backslash)
  const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  filterParts.push(
    `${concatInputs}concat=n=${scenes.length}:v=1:a=0,ass='${escapedAss}'[vout]`,
  );

  const voicePath = resolveSafeAudioPath(params.voiceoverUrl);
  let audioInputIndex = scenes.length;
  const hasMusic = params.production.bgMusicMood !== 'none';

  if (voicePath) {
    args.push('-i', voicePath);
  }

  if (hasMusic) {
    // Generate royalty-free calming harmonic drone inside FFmpeg (0 copyright risk)
    const freq =
      params.production.bgMusicMood === 'devotional-tanpura'
        ? 146.83
        : params.production.bgMusicMood === 'inspiring-pulse'
          ? 220
          : 174.61;
    args.push(
      '-f',
      'lavfi',
      '-t',
      String(totalVideoSec),
      '-i',
      `sine=frequency=${freq}:sample_rate=44100`,
    );
  }

  let audioMap = '';
  if (voicePath && hasMusic) {
    const vIdx = audioInputIndex;
    const mIdx = audioInputIndex + 1;
    const vVol = Math.max(0.2, Math.min(1.5, params.production.voiceVolume ?? 1.0));
    const mVol = Math.max(0.02, Math.min(0.4, params.production.bgMusicVolume ?? 0.15)) * 0.25;
    filterParts.push(
      `[${vIdx}:a]volume=${vVol},apad=whole_dur=${totalVideoSec}[va];` +
        `[${mIdx}:a]lowpass=f=480,volume=${mVol},afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, totalVideoSec - 1.5)}:d=1.5[ma];` +
        `[va][ma]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
    );
    audioMap = '[aout]';
  } else if (voicePath) {
    const vIdx = audioInputIndex;
    const vVol = Math.max(0.2, Math.min(1.5, params.production.voiceVolume ?? 1.0));
    filterParts.push(`[${vIdx}:a]volume=${vVol},apad=whole_dur=${totalVideoSec}[aout]`);
    audioMap = '[aout]';
  } else if (hasMusic) {
    const mIdx = audioInputIndex;
    const mVol = Math.max(0.04, Math.min(0.4, params.production.bgMusicVolume ?? 0.15)) * 0.25;
    filterParts.push(
      `[${mIdx}:a]lowpass=f=480,volume=${mVol},afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, totalVideoSec - 1.5)}:d=1.5[aout]`,
    );
    audioMap = '[aout]';
  } else {
    args.push('-f', 'lavfi', '-t', String(totalVideoSec), '-i', 'anullsrc=r=44100:cl=mono');
    audioMap = `${audioInputIndex}:a`;
  }

  args.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[vout]',
    '-map',
    audioMap,
    '-t',
    String(totalVideoSec),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    outputPath,
  );

  try {
    await execFileAsync('ffmpeg', args, { timeout: 120000 });
  } finally {
    fs.promises.unlink(assPath).catch(() => {});
  }

  return {
    renderedVideoUrl: `/api/media/${outputFilename}`,
    srtContent,
    renderDurationMs: Date.now() - startedAt,
    totalVideoSec,
  };
}
