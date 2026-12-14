import React, { useEffect, useState } from 'react';
import { ArrowRight, Calendar, Copy, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import {
  CONTENT_CATEGORIES,
  type ContentCategory,
  type SectionId,
  type SeoPackage,
  type StudioState,
  type VideoFormat,
  type VideoProject,
} from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface SeoProps {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SeoManagerView: React.FC<SeoProps> = ({
  state,
  project,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seo, setSeo] = useState<SeoPackage | null>(null);

  useEffect(() => {
    setSeo(project?.seo ? { ...project.seo } : null);
  }, [project?.id, project?.seo]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">Select a project to manage YouTube SEO metadata.</p>
      </div>
    );
  }

  const handleGenerateSeo = async () => {
    setGenerating(true);
    try {
      await apiFetch(`/api/projects/${project.id}/seo`, { method: 'POST' });
      await onRefresh();
      onBanner('success', 'SEO titles, description, tags, and IST publish timing generated.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSeo = async () => {
    if (!seo) return;
    setSaving(true);
    try {
      await apiFetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ seo, playlistName: seo.playlistSuggestion }),
      });
      await onRefresh();
      onBanner('success', 'SEO metadata saved to project.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    onBanner('info', `Copied ${label} to clipboard.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Bilingual Kannada + English Metadata · Zero Keyword Stuffing
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            YouTube SEO Automation
          </h1>
          <p className="text-sm text-slate-600">
            Active Project: <span className="font-kannada font-medium text-slate-900">{project.titleKannada}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={project.id}
            onChange={(e) => onSelectProject(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 max-w-[240px]"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titleEnglish}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateSeo}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Optimizing SEO...' : 'Generate SEO Package'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('publishing')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Next: Publishing Queue
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {seo ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Titles & Description</h2>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSeo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Metadata'}
              </button>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-medium text-slate-700">Kannada Title</label>
                <button
                  type="button"
                  onClick={() => copyText(seo.kannadaTitle, 'Kannada Title')}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <input
                type="text"
                value={seo.kannadaTitle}
                onChange={(e) => setSeo({ ...seo, kannadaTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm font-kannada border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">English Title</label>
              <input
                type="text"
                value={seo.englishTitle}
                onChange={(e) => setSeo({ ...seo, englishTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-medium text-slate-700">Video Description</label>
                <button
                  type="button"
                  onClick={() => copyText(seo.description, 'Description')}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <textarea
                rows={7}
                value={seo.description}
                onChange={(e) => setSeo({ ...seo, description: e.target.value })}
                className="w-full px-3 py-2 text-sm font-kannada leading-relaxed border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Search Tags (comma-separated)
              </label>
              <input
                type="text"
                value={seo.tags.join(', ')}
                onChange={(e) =>
                  setSeo({
                    ...seo,
                    tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Publishing Timing & Placement</h3>
              <div className="text-xs space-y-2 text-slate-600">
                <div>
                  <span className="font-medium text-slate-800">Recommended Time: </span>
                  <span className="font-mono-tabular text-amber-700">{seo.suggestedPublishTime}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-800">Playlist: </span>
                  {seo.playlistSuggestion}
                </div>
                <div>
                  <span className="font-medium text-slate-800">Thumbnail Hook Text: </span>
                  <span className="font-kannada">{seo.thumbnailText}</span>
                </div>
                <p className="pt-2 border-t border-slate-100 text-slate-500">{seo.rationale}</p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Suggested Pinned Comment</h3>
                <button
                  type="button"
                  onClick={() => copyText(seo.pinnedComment, 'Pinned Comment')}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <textarea
                rows={3}
                value={seo.pinnedComment}
                onChange={(e) => setSeo({ ...seo, pinnedComment: e.target.value })}
                className="w-full px-3 py-2 text-xs font-kannada border border-slate-200 rounded-lg"
              />
              <div className="text-xs text-slate-500">
                Hashtags: {seo.hashtags.join(' ')}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
          <p className="text-sm text-slate-600">
            No SEO package generated yet. Click &ldquo;Generate SEO Package&rdquo; to create Kannada & English metadata.
          </p>
        </div>
      )}
    </div>
  );
};

interface CalendarProps {
  state: StudioState;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ContentCalendarView: React.FC<CalendarProps> = ({ state, onRefresh, onBanner }) => {
  const [shortsPerDay, setShortsPerDay] = useState(state.settings.calendarConfig.shortsPerDay);
  const [longFormPerWeek, setLongFormPerWeek] = useState(state.settings.calendarConfig.longFormPerWeek);
  const [dailyResearchTime, setDailyResearchTime] = useState(state.settings.calendarConfig.dailyResearchTime);
  const [weeklyReviewDay, setWeeklyReviewDay] = useState(state.settings.calendarConfig.weeklyReviewDay);

  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newFormat, setNewFormat] = useState<VideoFormat>('Short (9:16)');
  const [newCategory, setNewCategory] = useState<ContentCategory>(CONTENT_CATEGORIES[0]);
  const [newTitle, setNewTitle] = useState('');

  const handleSaveTargets = async () => {
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          calendarConfig: {
            shortsPerDay,
            longFormPerWeek,
            dailyResearchTime,
            weeklyReviewDay,
          },
        }),
      });
      await onRefresh();
      onBanner('success', 'Publishing cadence targets updated.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      await apiFetch('/api/calendar', {
        method: 'POST',
        body: JSON.stringify({
          date: newDate,
          format: newFormat,
          category: newCategory,
          title: newTitle.trim(),
          status: 'planned',
        }),
      });
      setNewTitle('');
      await onRefresh();
      onBanner('success', 'Calendar slot added.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleDeleteSlot = async (id: string) => {
    await apiFetch(`/api/calendar/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const sortedSlots = [...state.calendarSlots].sort((a, b) => a.date.localeCompare(b.date));
  const backlogCount = state.projects.filter(
    (p) => p.status === 'Approved' || p.status === 'Scheduled',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Configurable Weekly Publishing Cadence · Backlog Protection
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Automated Content Calendar
          </h1>
          <p className="text-sm text-slate-600">
            Approved backlog ready for release: <span className="font-mono-tabular font-semibold text-slate-900">{backlogCount}</span> video(s)
          </p>
        </div>
      </div>

      {/* Cadence Configuration */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Channel Cadence Targets</h2>
          <button
            type="button"
            onClick={handleSaveTargets}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            <Save className="w-3.5 h-3.5" />
            Save Cadence
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Shorts per Day</label>
            <input
              type="number"
              min={0}
              max={5}
              value={shortsPerDay}
              onChange={(e) => setShortsPerDay(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Long-Form per Week</label>
            <input
              type="number"
              min={0}
              max={7}
              value={longFormPerWeek}
              onChange={(e) => setLongFormPerWeek(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Daily Research Run</label>
            <input
              type="text"
              value={dailyResearchTime}
              onChange={(e) => setDailyResearchTime(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Weekly Review Day</label>
            <select
              value={weeklyReviewDay}
              onChange={(e) => setWeeklyReviewDay(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {['Monday', 'Wednesday', 'Friday', 'Saturday', 'Sunday'].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Add Calendar Slot */}
      <form
        onSubmit={handleAddSlot}
        className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Publish Date</label>
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">Format</label>
          <select
            value={newFormat}
            onChange={(e) => setNewFormat(e.target.value as VideoFormat)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="Short (9:16)">Short (9:16)</option>
            <option value="Long-Form (16:9)">Long-Form (16:9)</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as ContentCategory)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            {CONTENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-700 mb-1">Kannada Topic</label>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="ಕನ್ನಡ ವಿಷಯದ ಶೀರ್ಷಿಕೆ..."
            className="w-full px-3 py-2 text-xs font-kannada border border-slate-200 rounded-lg"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Slot
          </button>
        </div>
      </form>

      {/* Scheduled Calendar Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Topic</th>
              <th className="py-3 px-4">Format & Category</th>
              <th className="py-3 px-4">Slot Status</th>
              <th className="py-3 px-4 text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {sortedSlots.map((slot) => (
              <tr key={slot.id} className="hover:bg-slate-50">
                <td className="py-3 px-4 text-xs font-mono-tabular text-slate-700 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {slot.date}
                  </span>
                </td>
                <td className="py-3 px-4 font-kannada text-slate-900">{slot.title}</td>
                <td className="py-3 px-4 text-xs text-slate-600">
                  {slot.format} · {slot.category}
                </td>
                <td className="py-3 px-4 text-xs font-medium text-amber-700 capitalize">
                  {slot.status.replace('_', ' ')}
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleDeleteSlot(slot.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
