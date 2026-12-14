import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { MEDIA_DIR } from './store.ts';

const execFileAsync = promisify(execFile);

export async function measureAudioDurationSec(filePath: string, fallbackSec: number): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 10000 },
    );
    const parsed = Number.parseFloat(stdout.trim());
    if (Number.isFinite(parsed) && parsed > 0.5) {
      return Math.max(1, Math.round(parsed));
    }
  } catch {
    // fallback if ffprobe unavailable
  }
  return fallbackSec;
}

function splitTextChunks(text: string, maxLen = 175): string[] {
  const sentences = text
    .replace(/\r/g, '')
    .split(/([.!?\n।]+)/)
    .reduce<string[]>((acc, part) => {
      if (!part) return acc;
      if (/^[.!?\n।]+$/.test(part) && acc.length > 0) {
        acc[acc.length - 1] += part;
      } else if (part.trim()) {
        acc.push(part.trim());
      }
      return acc;
    }, []);

  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Hard wrap long sentences on word boundaries
        const words = s.split(/\s+/);
        let sub = '';
        for (const w of words) {
          if ((sub + ' ' + w).trim().length <= maxLen) {
            sub = (sub + ' ' + w).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = w.slice(0, maxLen);
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.filter(Boolean);
}

async function synthesizeViaGoogleFreeTts(
  text: string,
  language: 'kn-IN' | 'en-IN',
): Promise<Buffer> {
  const tl = language === 'en-IN' ? 'en' : 'kn';
  const chunks = splitTextChunks(text, 175);
  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url =
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=${tl}&client=tw-ob&q=` +
      encodeURIComponent(chunk);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });
    if (!res.ok) {
      throw new Error(`Free Google TTS HTTP ${res.status}`);
    }
    const ab = await res.arrayBuffer();
    if (ab.byteLength > 0) {
      buffers.push(Buffer.from(ab));
    }
  }
  if (buffers.length === 0) {
    throw new Error('Free Google TTS returned empty audio.');
  }
  return Buffer.concat(buffers);
}

export async function synthesizeFreeKannadaTts(params: {
  text: string;
  language: 'kn-IN' | 'en-IN';
  gender: 'female' | 'male';
  speed: number;
  pitch: number;
}): Promise<{
  filename: string;
  voiceName: string;
  durationSec: number;
  engineLabel: string;
}> {
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }

  const cleanText = params.text.trim().slice(0, 3500);
  const fallbackEst = Math.max(
    2,
    Math.round(cleanText.split(/\s+/).length / 2.2 / Math.max(0.7, params.speed)),
  );

  const edgeVoice =
    params.language === 'en-IN'
      ? params.gender === 'female'
        ? 'en-IN-NeerjaNeural'
        : 'en-IN-PrabhatNeural'
      : params.gender === 'female'
        ? 'kn-IN-SapnaNeural'
        : 'kn-IN-GaganNeural';

  const ratePct = Math.round((Math.max(0.75, Math.min(1.35, params.speed)) - 1) * 100);
  const pitchHz = Math.round((Math.max(0.8, Math.min(1.2, params.pitch)) - 1) * 35);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${pitchHz}Hz`;

  const id = `vo-free-${Date.now()}`;
  const filename = `${id}.mp3`;
  const outPath = path.resolve(MEDIA_DIR, filename);

  // Try free Microsoft Edge Neural Kannada Voices first (highest natural quality, $0.00)
  let edgeSucceeded = false;
  let tts: MsEdgeTTS | null = null;
  try {
    tts = new MsEdgeTTS();
    await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText, {
      rate: rateStr,
      pitch: pitchStr,
    });
    const chunks: Buffer[] = [];
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Edge TTS stream timed out')), 30_000),
    );
    await Promise.race([
      (async () => {
        for await (const chunk of audioStream) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
      })(),
      timeoutPromise,
    ]);
    const buf = Buffer.concat(chunks);
    if (buf.byteLength > 256) {
      await fs.promises.writeFile(outPath, buf);
      edgeSucceeded = true;
    }
  } catch (err) {
    console.warn('Edge Neural TTS fallback triggered:', err instanceof Error ? err.message : err);
  } finally {
    try {
      tts?.close();
    } catch {
      // ignore close errors
    }
  }

  if (edgeSucceeded) {
    const durationSec = await measureAudioDurationSec(outPath, fallbackEst);
    return {
      filename,
      voiceName: edgeVoice,
      durationSec,
      engineLabel: 'Edge Neural (Free)',
    };
  }

  // Fallback to free Google Translate TTS (chunked MP3)
  const gBuf = await synthesizeViaGoogleFreeTts(cleanText, params.language);
  await fs.promises.writeFile(outPath, gBuf);
  const durationSec = await measureAudioDurationSec(outPath, fallbackEst);
  return {
    filename,
    voiceName: params.language === 'en-IN' ? 'Google Free en-IN' : 'Google Free kn-IN',
    durationSec,
    engineLabel: 'Google TTS (Free)',
  };
}
