import React, { useEffect, useState } from 'react';
import { ArrowRight, Download, Film, Plus, Trash2, Wand2 } from 'lucide-react';
import type { SectionId, StudioState, VideoFormat, VideoProject, VideoScene } from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const VideoProductionStudio: React.FC<Props> = ({
  state,
  project,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [format, setFormat] = useState<VideoFormat>('Short (9:16)');
  const [bgMusicMood, setBgMusicMood] = useState<'none' | 'devotional-tanpura' | 'calm-ambient' | 'inspiring-pulse'>('calm-ambient');
  const [bgMusicVolume, setBgMusicVolume] = useState(0.16);
  const [voiceVolume, setVoiceVolume] = useState(1.0);
  const [subtitleFont, setSubtitleFont] = useState<'Noto Sans Kannada' | 'Noto Serif Kannada'>('Noto Sans Kannada');
  const [scenes, setScenes] = useState<VideoScene[]>([]);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (project) {
      setFormat(project.production.format);
      setBgMusicMood(project.production.bgMusicMood);
      setBgMusicVolume(project.production.bgMusicVolume);
      setVoiceVolume(project.production.voiceVolume);
      setSubtitleFont(project.production.subtitleFont);
      setScenes(project.production.scenes);
    }
  }, [project?.id]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">Select a project to assemble and render video.</p>
      </div>
    );
  }

  const activeScript =
    project.scriptVersions.find((s) => s.version === project.activeScriptVersion) ||
    project.scriptVersions[0];

  const handleAutoSplitFromScript = () => {
    if (!activeScript) {
      onBanner('error', 'Generate or write a Kannada script first to auto-build scenes.');
      return;
    }
    const rawLines = [
      activeScript.hookKannada,
      ...activeScript.bodyKannada.split(/\n+/).filter((l) => l.trim().length > 0),
      activeScript.moralKannada,
      activeScript.ctaKannada,
    ].filter(Boolean);

    const matchingAssets = state.visualAssets.filter((a) => a.format === format);
    const pool = matchingAssets.length > 0 ? matchingAssets : state.visualAssets;

    const totalAudioSec = project.voiceover?.durationSec || rawLines.length * 5;
    const perSceneSec = Math.max(3, Math.round(totalAudioSec / Math.max(1, rawLines.length)));

    const generatedScenes: VideoScene[] = rawLines.map((line, idx) => ({
      id: `sc-${Date.now()}-${idx}`,
      order: idx + 1,
      durationSec: perSceneSec,
      captionKannada: line.trim().slice(0, 140),
      captionEnglish: activeScript.englishSummary.slice(0, 80),
      visualAssetUrl: pool[idx % pool.length].url,
      transition: idx % 2 === 0 ? 'fade' : 'zoom',
    }));

    setScenes(generatedScenes);
    onBanner('success', `Split Kannada script into ${generatedScenes.length} timed visual scenes.`);
  };

  const handleAddScene = () => {
    const pool = state.visualAssets.filter((a) => a.format === format);
    const visual = pool[0]?.url || state.visualAssets[0]?.url || '';
    setScenes((prev) => [
      ...prev,
      {
        id: `sc-${Date.now()}`,
        order: prev.length + 1,
        durationSec: 5,
        captionKannada: 'ಹೊಸ ದೃಶ್ಯದ ಕನ್ನಡ ಉಪಶೀರ್ಷಿಕೆ',
        captionEnglish: 'New scene subtitle',
        visualAssetUrl: visual,
        transition: 'fade',
      },
    ]);
  };

  const handleUpdateScene = (id: string, patch: Partial<VideoScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleDeleteScene = (id: string) => {
    setScenes((prev) => prev.filter((s) => s.id !== id));
  };

  const handleRenderMp4 = async () => {
    if (scenes.length === 0) {
      onBanner('error', 'Add at least one scene before rendering.');
      return;
    }
    setRendering(true);
    try {
      const productionPayload = {
        format,
        resolution: format === 'Short (9:16)' ? '1080x1920' : '1920x1080',
        bgMusicMood,
        bgMusicVolume,
        voiceVolume,
        subtitleFont,
        subtitleColor: '#FDE68A',
        scenes,
      };
      const res = await apiFetch<{ renderDurationMs: number; totalVideoSec: number }>(
        `/api/projects/${project.id}/render`,
        {
          method: 'POST',
          body: JSON.stringify({ production: productionPayload }),
        },
      );
      await onRefresh();
      onBanner(
        'success',
        `Rendered ${productionPayload.resolution} MP4 (${res.totalVideoSec}s) in ${(res.renderDurationMs / 1000).toFixed(1)}s via FFmpeg.`,
      );
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setRendering(false);
    }
  };

  const handleDownloadSrt = () => {
    if (!project.production.srtContent) return;
    const blob = new Blob([project.production.srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-kannada-subtitles.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalSec = scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Local FFmpeg H.264 Renderer · 9:16 Shorts & 16:9 Long-Form · Kannada Subtitles
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Automated Video Production Studio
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
            onClick={() => onNavigate('thumbnails')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Next: Thumbnails
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Render Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Output Format</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as VideoFormat)}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="Short (9:16)">Shorts (9:16 · 1080×1920)</option>
            <option value="Long-Form (16:9)">Long-Form (16:9 · 1920×1080)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Ambient Sound Bed</label>
          <select
            value={bgMusicMood}
            onChange={(e) => setBgMusicMood(e.target.value as any)}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="calm-ambient">Calm Ambient Drone (Free)</option>
            <option value="devotional-tanpura">Devotional Tanpura Drone (Free)</option>
            <option value="inspiring-pulse">Warm Harmonic Pad (Free)</option>
            <option value="none">Voiceover Only (No Music)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Subtitle Font</label>
          <select
            value={subtitleFont}
            onChange={(e) => setSubtitleFont(e.target.value as any)}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="Noto Sans Kannada">Noto Sans Kannada (Clean)</option>
            <option value="Noto Serif Kannada">Noto Serif Kannada (Editorial)</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs text-slate-600 mb-1">
            <span>Music Mix</span>
            <span className="font-mono-tabular">{Math.round(bgMusicVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.05"
            max="0.40"
            step="0.02"
            value={bgMusicVolume}
            onChange={(e) => setBgMusicVolume(Number(e.target.value))}
            className="w-full accent-amber-700"
          />
        </div>

        <button
          type="button"
          disabled={rendering}
          onClick={handleRenderMp4}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Film className="w-3.5 h-3.5" />
          {rendering ? 'Rendering MP4...' : `Render MP4 (${totalSec}s)`}
        </button>
      </div>

      {/* Main Split: Scene Timeline Editor + Live Video Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Scene-by-Scene Storyboard ({scenes.length} scenes · {totalSec}s)
              </h2>
              <p className="text-xs text-slate-500">
                Voiceover synced: {project.voiceover ? `${project.voiceover.durationSec}s WAV attached` : 'No WAV yet (renders silent/ambient track)'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAutoSplitFromScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Auto-Split Script
              </button>
              <button
                type="button"
                onClick={handleAddScene}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Scene
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {scenes.map((scene, idx) => (
              <div
                key={scene.id}
                className="border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
              >
                <div className="md:col-span-3 space-y-2">
                  <div className="aspect-video bg-slate-100 rounded overflow-hidden border border-slate-200">
                    <img
                      src={scene.visualAssetUrl}
                      alt={`Scene ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <select
                    value={scene.visualAssetUrl}
                    onChange={(e) => handleUpdateScene(scene.id, { visualAssetUrl: e.target.value })}
                    className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                  >
                    {state.visualAssets.map((a) => (
                      <option key={a.id} value={a.url}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-7 space-y-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Scene {idx + 1} · Kannada Subtitle Overlay
                    </label>
                    <textarea
                      rows={2}
                      value={scene.captionKannada}
                      onChange={(e) => handleUpdateScene(scene.id, { captionKannada: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-kannada border border-slate-200 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      English Caption / SRT Reference
                    </label>
                    <input
                      type="text"
                      value={scene.captionEnglish}
                      onChange={(e) => handleUpdateScene(scene.id, { captionEnglish: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Sec
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scene.durationSec}
                      onChange={(e) =>
                        handleUpdateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteScene(scene.id)}
                    className="w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs text-red-600 border border-slate-200 rounded hover:bg-red-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Rendered MP4 Preview Player */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Rendered Preview</h2>
            {project.production.renderedAt && (
              <span className="text-xs text-slate-500 font-mono-tabular">
                {project.production.resolution}
              </span>
            )}
          </div>

          {project.production.renderedVideoUrl ? (
            <div className="space-y-3">
              <div
                className={`mx-auto bg-slate-950 rounded-lg overflow-hidden border border-slate-200 ${
                  project.production.format === 'Short (9:16)' ? 'max-w-[260px] aspect-[9/16]' : 'aspect-video'
                }`}
              >
                <video
                  key={project.production.renderedVideoUrl}
                  controls
                  src={project.production.renderedVideoUrl}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={project.production.renderedVideoUrl}
                  download={`kannada-vlog-hive-${project.id}.mp4`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download MP4
                </a>
                {project.production.srtContent && (
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    SRT
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-lg px-4 space-y-2">
              <p className="text-xs text-slate-600">
                No MP4 video rendered yet for this project.
              </p>
              <p className="text-xs text-slate-500">
                Click &ldquo;Render MP4&rdquo; above to compile scenes, Kannada subtitles, and voiceover using local FFmpeg.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
