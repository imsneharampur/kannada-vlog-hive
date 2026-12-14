import React, { useEffect, useState } from 'react';
import { ArrowRight, History, Save, Sparkles } from 'lucide-react';
import type { ScriptMode, SectionId, StudioState, VideoProject } from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const SCRIPT_MODES: Array<{ value: ScriptMode; label: string }> = [
  { value: 'motivational-quote', label: 'Original Kannada Quote (3–4 lines)' },
  { value: 'shorts-30-60s', label: 'YouTube Shorts Script (30–60s)' },
  { value: 'storytelling-3-5m', label: 'Storytelling Script (3–5 min)' },
  { value: 'longform-8-15m', label: 'Long-Form Script (8–15 min)' },
  { value: 'devotional-narrative', label: 'Devotional & Spiritual Narrative' },
  { value: 'emotional-inspirational', label: 'Emotional & Inspirational Story' },
];

export const ScriptStudio: React.FC<Props> = ({
  state,
  project,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [mode, setMode] = useState<ScriptMode>('shorts-30-60s');
  const [customNotes, setCustomNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeScript =
    project?.scriptVersions.find((s) => s.version === project.activeScriptVersion) ||
    project?.scriptVersions[0];

  const [hookKn, setHookKn] = useState('');
  const [bodyKn, setBodyKn] = useState('');
  const [moralKn, setMoralKn] = useState('');
  const [ctaKn, setCtaKn] = useState('');
  const [engSummary, setEngSummary] = useState('');

  useEffect(() => {
    if (activeScript) {
      setMode(activeScript.mode);
      setHookKn(activeScript.hookKannada);
      setBodyKn(activeScript.bodyKannada);
      setMoralKn(activeScript.moralKannada);
      setCtaKn(activeScript.ctaKannada);
      setEngSummary(activeScript.englishSummary);
    } else {
      setHookKn('');
      setBodyKn('');
      setMoralKn('');
      setCtaKn('');
      setEngSummary('');
    }
  }, [project?.id, activeScript?.version]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <p className="text-sm text-slate-600">Select or create a video project to draft Kannada scripts.</p>
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
        >
          Go to Overview
        </button>
      </div>
    );
  }

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await apiFetch(`/api/projects/${project.id}/script`, {
        method: 'POST',
        body: JSON.stringify({ mode, customNotes }),
      });
      await onRefresh();
      onBanner('success', 'New Kannada script version generated and saved.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!activeScript) return;
    setSaving(true);
    try {
      const fullWords = `${hookKn} ${bodyKn} ${moralKn} ${ctaKn}`.trim().split(/\s+/).filter(Boolean).length;
      const updatedVersions = project.scriptVersions.map((sv) =>
        sv.version === activeScript.version
          ? {
              ...sv,
              hookKannada: hookKn,
              bodyKannada: bodyKn,
              moralKannada: moralKn,
              ctaKannada: ctaKn,
              englishSummary: engSummary,
              wordCount: fullWords,
            }
          : sv,
      );
      await apiFetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ scriptVersions: updatedVersions }),
      });
      await onRefresh();
      onBanner('success', 'Script edits saved.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleApproveScript = async () => {
    try {
      await apiFetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Script' }),
      });
      await onRefresh();
      onNavigate('voiceover');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Natural Kannada Grammar · Pronunciation Guidance · Version History
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            AI Kannada Script Generator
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
            onClick={handleApproveScript}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Send to Voiceover Studio
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Generation Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Script Format & Duration</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ScriptMode)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {SCRIPT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Creative Direction / Cultural Notes (Optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="e.g. Gentle North Karnataka warmth, focus on parents' sacrifice, calm ending..."
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generating ? 'Writing Kannada Script...' : 'Generate New Version'}
              </button>
            </div>
          </div>
        </div>

        {/* Version Switcher */}
        {project.scriptVersions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Versions:</span>
              {project.scriptVersions.map((sv) => (
                <button
                  key={sv.version}
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/projects/${project.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ activeScriptVersion: sv.version }),
                    });
                    await onRefresh();
                  }}
                  className={`px-2.5 py-1 rounded-md font-mono-tabular ${
                    sv.version === project.activeScriptVersion
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  v{sv.version} ({sv.wordCount}w)
                </button>
              ))}
            </div>
            {activeScript && (
              <div className="text-xs text-slate-500 font-mono-tabular">
                Target: ~{activeScript.durationTargetSec}s · Model: {activeScript.modelUsed}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Script Editor */}
      {activeScript ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Kannada Script Editor (v{activeScript.version})
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveEdits}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Script'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                1. Opening Hook (First 3–5 Seconds)
              </label>
              <textarea
                rows={2}
                value={hookKn}
                onChange={(e) => setHookKn(e.target.value)}
                className="w-full px-3 py-2 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                2. Storytelling / Main Narrative
              </label>
              <textarea
                rows={8}
                value={bodyKn}
                onChange={(e) => setBodyKn(e.target.value)}
                className="w-full px-3 py-2 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                3. Meaningful Message / Takeaway
              </label>
              <textarea
                rows={2}
                value={moralKn}
                onChange={(e) => setMoralKn(e.target.value)}
                className="w-full px-3 py-2 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                4. Closing & Channel CTA
              </label>
              <textarea
                rows={2}
                value={ctaKn}
                onChange={(e) => setCtaKn(e.target.value)}
                className="w-full px-3 py-2 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">English Summary</h3>
              <textarea
                rows={4}
                value={engSummary}
                onChange={(e) => setEngSummary(e.target.value)}
                className="w-full px-3 py-2 text-xs text-slate-700 leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Kannada Pronunciation & Delivery Notes
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                {activeScript.pronunciationNotes.map((note, idx) => (
                  <li key={idx} className="pb-2 border-b border-slate-100 last:border-b-0 font-kannada">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No script has been generated for this project yet. Click &ldquo;Generate New Version&rdquo; above to write a natural Kannada script.
          </p>
        </div>
      )}
    </div>
  );
};
