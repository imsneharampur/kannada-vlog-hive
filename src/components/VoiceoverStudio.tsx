import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Mic,
  Play,
  Save,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { SectionId, StudioState, VideoProject } from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read audio file'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceoverStudio: React.FC<Props> = ({
  state,
  project,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const activeScript =
    project?.scriptVersions.find((s) => s.version === project.activeScriptVersion) ||
    project?.scriptVersions[0];

  const defaultProvider: 'free-neural-tts' | 'gemini-tts' | 'elevenlabs-clone' | 'custom-tts' =
    state.settings.ttsProvider === 'elevenlabs-clone'
      ? 'elevenlabs-clone'
      : state.settings.ttsProvider === 'custom-tts'
        ? 'custom-tts'
        : state.settings.ttsProvider === 'gemini-3.8-flash-lite-tts'
          ? 'gemini-tts'
          : 'free-neural-tts';

  const [ttsEngine, setTtsEngine] = useState<
    'free-neural-tts' | 'gemini-tts' | 'elevenlabs-clone' | 'custom-tts'
  >(defaultProvider);
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState<string>(
    state.settings.elevenLabsVoiceId || '',
  );
  const [language, setLanguage] = useState<'kn-IN' | 'en-IN'>('kn-IN');
  const [gender, setGender] = useState<'female' | 'male'>(state.settings.defaultVoiceGender);
  const [style, setStyle] = useState<'motivational' | 'devotional' | 'emotional' | 'calm'>(
    state.settings.defaultVoiceStyle,
  );
  const [speed, setSpeed] = useState<number>(state.settings.defaultVoiceSpeed);
  const [pitch, setPitch] = useState<number>(1.0);
  const [pauseMs, setPauseMs] = useState<number>(350);
  const [narrationText, setNarrationText] = useState('');
  const [synthesizing, setSynthesizing] = useState(false);

  // Voice Sample Recorder / Uploader state
  const [sampleName, setSampleName] = useState('My Kannada Studio Voice');
  const [sampleLanguage, setSampleLanguage] = useState<'kn-IN' | 'en-IN'>('kn-IN');
  const [sampleNotes, setSampleNotes] = useState('');
  const [sampleElId, setSampleElId] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pendingBlob, setPendingBlob] = useState<{
    blob: Blob;
    previewUrl: string;
    durationSec: number;
  } | null>(null);
  const [savingSample, setSavingSample] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    if (activeScript) {
      setNarrationText(
        `${activeScript.hookKannada}\n\n${activeScript.bodyKannada}\n\n${activeScript.moralKannada}\n\n${activeScript.ctaKannada}`,
      );
    } else if (project) {
      setNarrationText(project.titleKannada);
    }
  }, [project?.id, activeScript?.version]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (pendingBlob?.previewUrl) URL.revokeObjectURL(pendingBlob.previewUrl);
    };
  }, [pendingBlob?.previewUrl]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">Select a project to generate voiceovers.</p>
      </div>
    );
  }

  const activeSample = state.voiceSamples.find(
    (s) => s.id === state.settings.activeVoiceSampleId,
  );

  const handleGenerateTts = async () => {
    if (!narrationText.trim()) {
      onBanner('error', 'Narration script text cannot be empty.');
      return;
    }
    setSynthesizing(true);
    try {
      await apiFetch(`/api/projects/${project.id}/voiceover`, {
        method: 'POST',
        body: JSON.stringify({
          text: narrationText,
          language,
          gender,
          style,
          speed,
          pitch,
          pauseMs,
          providerOverride: ttsEngine,
          elevenLabsVoiceId: elevenLabsVoiceId.trim() || undefined,
          voiceSampleUrl: activeSample?.sampleAudioUrl,
        }),
      });
      await onRefresh();
      onBanner('success', `Voiceover synthesized (${ttsEngine}) and attached to project.`);
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSynthesizing(false);
    }
  };

  const handleBrowserPreview = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onBanner('error', 'Browser speech synthesis is unavailable in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(narrationText.slice(0, 600));
    utter.lang = language;
    utter.rate = speed;
    utter.pitch = pitch;
    const voices = window.speechSynthesis.getVoices();
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(language.slice(0, 2)));
    if (matched) utter.voice = matched;
    window.speechSynthesis.speak(utter);
    onBanner('info', `Playing zero-cost browser preview (${matched ? matched.name : language}).`);
  };

  const handleSaveDefaults = async () => {
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          defaultVoiceGender: gender,
          defaultVoiceStyle: style,
          defaultVoiceSpeed: speed,
          ttsProvider:
            ttsEngine === 'free-neural-tts'
              ? 'free-neural-tts'
              : ttsEngine === 'elevenlabs-clone'
                ? 'elevenlabs-clone'
                : ttsEngine === 'custom-tts'
                  ? 'custom-tts'
                  : 'gemini-3.8-flash-lite-tts',
          elevenLabsVoiceId: elevenLabsVoiceId.trim(),
        }),
      });
      await onRefresh();
      onBanner('success', 'Saved voice engine and persona settings as channel default.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onBanner('error', 'Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const dur = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const previewUrl = URL.createObjectURL(blob);
        setPendingBlob({ blob, previewUrl, durationSec: dur });
        setRecording(false);
      };
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setRecording(true);
      recorder.start();
      mediaRecorderRef.current = recorder;
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch (err: any) {
      onBanner('error', err?.message || 'Microphone access denied.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8_000_000) {
      onBanner('error', 'Audio file must be 8 MB or smaller.');
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    const audio = new Audio(previewUrl);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.max(1, Math.round(audio.duration)) : 15;
      setPendingBlob({ blob: file, previewUrl, durationSec: dur });
    };
    audio.onerror = () => {
      setPendingBlob({ blob: file, previewUrl, durationSec: 15 });
    };
  };

  const handleSaveSample = async () => {
    if (!pendingBlob) {
      onBanner('error', 'Record your voice or upload an audio file first.');
      return;
    }
    if (!sampleName.trim()) {
      onBanner('error', 'Enter a name for this voice sample.');
      return;
    }
    setSavingSample(true);
    try {
      const base64Audio = await blobToBase64(pendingBlob.blob);
      await apiFetch('/api/voice-samples', {
        method: 'POST',
        body: JSON.stringify({
          name: sampleName.trim(),
          language: sampleLanguage,
          base64Audio,
          mimeType: pendingBlob.blob.type || 'audio/webm',
          durationSec: pendingBlob.durationSec,
          notes: sampleNotes.trim(),
          elevenLabsVoiceId: sampleElId.trim() || undefined,
        }),
      });
      setPendingBlob(null);
      setSampleNotes('');
      await onRefresh();
      onBanner('success', 'Saved your Kannada voice sample to the studio library.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSavingSample(false);
    }
  };

  const handleAttachRecordedVoice = async (sampleId: string) => {
    try {
      await apiFetch(`/api/projects/${project.id}/voiceover/attach-sample`, {
        method: 'POST',
        body: JSON.stringify({ sampleId, style }),
      });
      await onRefresh();
      onBanner('success', 'Attached your recorded voice directly to this video project.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleSetActiveSample = async (sampleId: string, linkedElId?: string) => {
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          activeVoiceSampleId: sampleId,
          ...(linkedElId ? { elevenLabsVoiceId: linkedElId } : {}),
        }),
      });
      if (linkedElId) setElevenLabsVoiceId(linkedElId);
      await onRefresh();
      onBanner('info', 'Set as active reference voice for future automated pipelines.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleDeleteSample = async (sampleId: string) => {
    try {
      await apiFetch(`/api/voice-samples/${sampleId}`, { method: 'DELETE' });
      await onRefresh();
      onBanner('info', 'Voice sample removed.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Kannada AI Voices · Creator Voice Recording & Pluggable Voice Cloning
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            AI Voiceover & Voice Cloning Studio
          </h1>
          <p className="text-sm text-slate-600">
            Active Project: <span className="font-kannada font-medium text-slate-900">{project.titleKannada}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={project.id}
            onChange={(e) => onSelectProject(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 max-w-[260px]"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titleEnglish}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onNavigate('video')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Next: Video Studio
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Voice Controls */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Voice Configuration</h2>
            <button
              type="button"
              onClick={handleSaveDefaults}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Defaults
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Synthesis Engine</label>
            <select
              value={ttsEngine}
              onChange={(e) =>
                setTtsEngine(
                  e.target.value as
                    | 'free-neural-tts'
                    | 'gemini-tts'
                    | 'elevenlabs-clone'
                    | 'custom-tts',
                )
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="free-neural-tts">Free Neural Kannada Voices ($0 · Sapna / Gagan, No Key)</option>
              <option value="gemini-tts">Gemini Free-Tier TTS Voices (WAV)</option>
              <option value="custom-tts">Free Self-Hosted Voice Clone (Colab / HF XTTS-v2)</option>
              <option value="elevenlabs-clone">ElevenLabs Voice Clone (Optional Paid API)</option>
            </select>
          </div>

          {ttsEngine === 'elevenlabs-clone' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="text-[11px] text-slate-600">
                Server key status:{' '}
                <span className={state.elevenLabsConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                  {state.elevenLabsConfigured ? 'ELEVENLABS_API_KEY Ready' : 'Set ELEVENLABS_API_KEY in server .env'}
                </span>
              </div>
              <label className="block text-xs font-medium text-slate-700">
                Cloned Voice ID (Non-secret)
              </label>
              <input
                type="text"
                value={elevenLabsVoiceId}
                onChange={(e) => setElevenLabsVoiceId(e.target.value)}
                placeholder="e.g. 21m00Tcm4TlvDq8ikWAM"
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white"
              />
            </div>
          )}

          {ttsEngine === 'custom-tts' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-[11px] text-slate-600">
              <div>
                Server endpoint:{' '}
                <span className={state.customTtsConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                  {state.customTtsConfigured ? 'CUSTOM_TTS_URL Configured' : 'Set CUSTOM_TTS_URL in server .env'}
                </span>
              </div>
              <div>
                Reference sample:{' '}
                <span className="font-medium text-slate-800">
                  {activeSample ? activeSample.name : 'Save & activate a voice sample below'}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'kn-IN' | 'en-IN')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="kn-IN">Kannada (Primary · kn-IN)</option>
              <option value="en-IN">Indian English (Secondary · en-IN)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Voice Persona</label>
            <div className="grid grid-cols-2 gap-2">
              {(['female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border capitalize ${
                    gender === g
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Kannada {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Narration Tone</label>
            <select
              value={style}
              onChange={(e) =>
                setStyle(e.target.value as 'motivational' | 'devotional' | 'emotional' | 'calm')
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="motivational">Motivational & Inspiring</option>
              <option value="devotional">Devotional & Peaceful</option>
              <option value="emotional">Emotional Storytelling</option>
              <option value="calm">Calm & Meditative</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Speed</span>
              <span className="font-mono-tabular">{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.75"
              max="1.35"
              step="0.05"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full accent-amber-700"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Pitch</span>
              <span className="font-mono-tabular">{pitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.80"
              max="1.20"
              step="0.05"
              value={pitch}
              onChange={(e) => setPitch(Number(e.target.value))}
              className="w-full accent-amber-700"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Sentence Pause</span>
              <span className="font-mono-tabular">{pauseMs} ms</span>
            </div>
            <input
              type="range"
              min="150"
              max="800"
              step="50"
              value={pauseMs}
              onChange={(e) => setPauseMs(Number(e.target.value))}
              className="w-full accent-amber-700"
            />
          </div>
        </div>

        {/* Script Input & Audio Player */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Narration Script</h2>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {narrationText.trim().length} / 3500 chars
              </span>
            </div>

            <textarea
              rows={10}
              value={narrationText}
              onChange={(e) => setNarrationText(e.target.value)}
              placeholder="Paste or edit the Kannada narration text here..."
              className="w-full px-3 py-2.5 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleBrowserPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Free Browser Speech Preview
              </button>

              <button
                type="button"
                disabled={synthesizing}
                onClick={handleGenerateTts}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                {synthesizing
                  ? 'Synthesizing Audio...'
                  : ttsEngine === 'free-neural-tts'
                    ? 'Generate Free Kannada Voiceover (MP3 · $0)'
                    : ttsEngine === 'elevenlabs-clone'
                      ? 'Synthesize With Cloned Voice'
                      : ttsEngine === 'custom-tts'
                        ? 'Synthesize via Free Self-Hosted Clone'
                        : 'Generate Gemini Voiceover (WAV)'}
              </button>
            </div>
          </div>

          {/* Generated Audio Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Rendered Audio Output</h3>
              {project.voiceover && (
                <a
                  href={project.voiceover.audioUrl}
                  download={`kannada-vlog-hive-${project.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 hover:text-amber-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Audio ({project.voiceover.durationSec}s)
                </a>
              )}
            </div>

            {project.voiceover ? (
              <div className="space-y-2">
                <div className="text-xs text-slate-500">
                  Engine: {project.voiceover.provider} · Voice: {project.voiceover.voiceName} · Style:{' '}
                  {project.voiceover.style} · Speed: {project.voiceover.speed}x · Duration:{' '}
                  <span className="font-mono-tabular">{project.voiceover.durationSec}s</span>
                </div>
                <audio controls src={project.voiceover.audioUrl} className="w-full" />
              </div>
            ) : (
              <div className="py-4 text-xs text-slate-500 flex items-center gap-2">
                <Play className="w-4 h-4 text-slate-400" />
                No audio attached yet. Generate AI speech above or attach your own voice recording below.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Creator Sample Voice Library */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Your Voice Samples (Record or Upload)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Record 30–60s of clean Kannada speech or upload an MP3/WAV file. Use your recording directly in FFmpeg video rendering, or pair it with ElevenLabs / a self-hosted IndicF5 or XTTS-v2 server for automatic future videos.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recorder & Uploader */}
          <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/60">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Profile Name</label>
                <input
                  type="text"
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Language</label>
                <select
                  value={sampleLanguage}
                  onChange={(e) => setSampleLanguage(e.target.value as 'kn-IN' | 'en-IN')}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                >
                  <option value="kn-IN">Kannada (kn-IN)</option>
                  <option value="en-IN">Indian English (en-IN)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Linked ElevenLabs Voice ID (Optional)
                </label>
                <input
                  type="text"
                  value={sampleElId}
                  onChange={(e) => setSampleElId(e.target.value)}
                  placeholder="Optional cloned Voice ID"
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={sampleNotes}
                  onChange={(e) => setSampleNotes(e.target.value)}
                  placeholder="e.g. Warm morning tone, mic 15cm"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!recording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Record From Mic
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop ({recordSeconds}s)
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Upload MP3 / WAV / M4A
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {pendingBlob && (
              <div className="pt-2 space-y-2 border-t border-slate-200">
                <div className="text-xs text-slate-600">
                  Ready to save ({pendingBlob.durationSec}s · {(pendingBlob.blob.size / 1024).toFixed(0)} KB)
                </div>
                <audio controls src={pendingBlob.previewUrl} className="w-full" />
                <button
                  type="button"
                  disabled={savingSample}
                  onClick={handleSaveSample}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSample ? 'Saving Sample...' : 'Save Voice Sample to Library'}
                </button>
              </div>
            )}
          </div>

          {/* Saved Samples List */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Voice Profiles ({state.voiceSamples.length})
            </h3>
            {state.voiceSamples.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                No voice samples saved yet. Record or upload a 30-second Kannada reading sample on the left.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {state.voiceSamples.map((sample) => {
                  const isActive = state.settings.activeVoiceSampleId === sample.id;
                  return (
                    <div
                      key={sample.id}
                      className="border border-slate-200 rounded-lg p-3 space-y-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {sample.name}
                            {isActive ? ' · Active Reference' : ''}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {sample.language} · {sample.durationSec}s
                            {sample.elevenLabsVoiceId ? ` · ElevenLabs ID: ${sample.elevenLabsVoiceId}` : ''}
                            {sample.notes ? ` · ${sample.notes}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSample(sample.id)}
                          aria-label="Delete voice sample"
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <audio controls src={sample.sampleAudioUrl} className="w-full h-8" />

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleAttachRecordedVoice(sample.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          Use Directly in This Video
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetActiveSample(sample.id, sample.elevenLabsVoiceId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Check className="w-3 h-3" />
                          {isActive ? 'Active Reference' : 'Set as Reference'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
