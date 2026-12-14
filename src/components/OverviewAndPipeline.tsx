import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Play, Plus, Search, Trash2 } from 'lucide-react';
import {
  CONTENT_CATEGORIES,
  VIDEO_STATUS_ORDER,
  type ContentCategory,
  type SectionId,
  type StudioState,
  type VideoFormat,
  type VideoProject,
  type VideoStatus,
} from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const OverviewAndPipeline: React.FC<Props> = ({
  state,
  selectedProjectId,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VideoStatus | 'All'>('All');
  const [formatFilter, setFormatFilter] = useState<VideoFormat | 'All'>('All');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'status'>('updated');
  const [showNewForm, setShowNewForm] = useState(false);

  const [newTitleKn, setNewTitleKn] = useState('');
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newCategory, setNewCategory] = useState<ContentCategory>(CONTENT_CATEGORIES[0]);
  const [newFormat, setNewFormat] = useState<VideoFormat>('Short (9:16)');
  const [creating, setCreating] = useState(false);
  const [runningWorkflowId, setRunningWorkflowId] = useState<string | null>(null);

  const stageCounts = useMemo(() => {
    const map: Record<VideoStatus, number> = {
      Idea: 0,
      Research: 0,
      Script: 0,
      Voiceover: 0,
      Production: 0,
      Review: 0,
      Approved: 0,
      Scheduled: 0,
      Published: 0,
    };
    state.projects.forEach((p) => {
      map[p.status] = (map[p.status] || 0) + 1;
    });
    return map;
  }, [state.projects]);

  const filteredProjects = useMemo(() => {
    return state.projects
      .filter((p) => {
        if (statusFilter !== 'All' && p.status !== statusFilter) return false;
        if (formatFilter !== 'All' && p.format !== formatFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            p.titleKannada.toLowerCase().includes(q) ||
            p.titleEnglish.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.titleEnglish.localeCompare(b.titleEnglish);
        if (sortBy === 'status') {
          return VIDEO_STATUS_ORDER.indexOf(a.status) - VIDEO_STATUS_ORDER.indexOf(b.status);
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [state.projects, statusFilter, formatFilter, searchQuery, sortBy]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleKn.trim() && !newTitleEn.trim()) {
      onBanner('error', 'Enter a Kannada or English title.');
      return;
    }
    setCreating(true);
    try {
      const created = await apiFetch<VideoProject>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          titleKannada: newTitleKn.trim() || newTitleEn.trim(),
          titleEnglish: newTitleEn.trim() || newTitleKn.trim(),
          category: newCategory,
          format: newFormat,
        }),
      });
      setNewTitleKn('');
      setNewTitleEn('');
      setShowNewForm(false);
      onSelectProject(created.id);
      await onRefresh();
      onBanner('success', `Created project "${created.titleEnglish}".`);
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleRunFullPipeline = async (projectId: string) => {
    setRunningWorkflowId(projectId);
    try {
      await apiFetch(`/api/workflows/run/${projectId}`, { method: 'POST' });
      await onRefresh();
      onBanner('success', 'Automated pipeline finished and placed video into Human Review Queue.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setRunningWorkflowId(null);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await apiFetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      await onRefresh();
      onBanner('info', 'Project removed from studio pipeline.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Kannada Title', 'English Title', 'Category', 'Format', 'Status', 'Publish Mode', 'Updated At'];
    const rows = filteredProjects.map((p) => [
      p.id,
      `"${p.titleKannada.replace(/"/g, '""')}"`,
      `"${p.titleEnglish.replace(/"/g, '""')}"`,
      `"${p.category}"`,
      p.format,
      p.status,
      p.publishMode,
      p.updatedAt,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kannada-vlog-hive-pipeline-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reviewCount = stageCounts.Review;
  const approvedCount = stageCounts.Approved + stageCounts.Scheduled;
  const unreadNotifs = state.notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-8">
      {/* Studio Overview Header & Primary Metrics */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700 tracking-wide">
            The Kannada Vlog Hive · Faceless YouTube Production System
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Studio Overview & Production Pipeline
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Review researched Kannada topics, approve scripts and rendered videos, and monitor channel readiness from a single workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('research')}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Generate 10 Daily Ideas
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Video Project
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Active Pipeline Projects</div>
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900">
            {state.projects.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {stageCounts.Published} published · {state.researchIdeas.length} researched ideas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Human Review Queue</div>
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-amber-700">
            {reviewCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {approvedCount} approved / scheduled for release
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Monthly AI Spend / Cap</div>
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900">
            ${state.currentMonthSpendUsd.toFixed(4)}
            <span className="text-sm font-normal text-slate-500">
              {' '}
              / ${state.settings.monthlyBudgetUsd.toFixed(2)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Tier: {state.settings.providerTier} · {state.settings.llmProvider}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Weekly Cadence Target</div>
          <div className="mt-2 text-2xl font-semibold font-mono-tabular text-slate-900">
            {state.settings.calendarConfig.shortsPerDay}/day · {state.settings.calendarConfig.longFormPerWeek}/wk
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {unreadNotifs} unread studio alerts · Role: {state.settings.activeRole}
          </div>
        </div>
      </div>

      {/* Inline New Project Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateProject}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Create New Video Project</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kannada Title (Primary)
              </label>
              <input
                type="text"
                value={newTitleKn}
                onChange={(e) => setNewTitleKn(e.target.value)}
                placeholder="ಉದಾ: ಬೆಳಗಿನ ಧನಾತ್ಮಕ ಚಿಂತನೆಗಳು"
                className="w-full px-3 py-2 text-sm font-kannada border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                English Title / Working Reference
              </label>
              <input
                type="text"
                value={newTitleEn}
                onChange={(e) => setNewTitleEn(e.target.value)}
                placeholder="e.g. Morning Positive Mindset Lessons"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ContentCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {CONTENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Format</label>
              <select
                value={newFormat}
                onChange={(e) => setNewFormat(e.target.value as VideoFormat)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Short (9:16)">Short (9:16 · 1080×1920)</option>
                <option value="Long-Form (16:9)">Long-Form (16:9 · 1920×1080)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      )}

      {/* 9-Stage Lifecycle Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">9-Stage Lifecycle Status</h2>
          <button
            type="button"
            onClick={() => setStatusFilter('All')}
            className={`text-xs font-medium ${statusFilter === 'All' ? 'text-amber-700 underline' : 'text-slate-500 hover:text-slate-900'}`}
          >
            Show All Stages
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {VIDEO_STATUS_ORDER.map((stage) => {
            const active = statusFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStatusFilter(active ? 'All' : stage)}
                className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="text-xs font-medium truncate">{stage}</div>
                <div
                  className={`mt-1 text-lg font-semibold font-mono-tabular ${
                    active ? 'text-amber-300' : 'text-slate-900'
                  }`}
                >
                  {stageCounts[stage]}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pipeline Search, Filters, Sorting & Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Kannada or English titles, categories..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as VideoFormat | 'All')}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="All">All Formats</option>
              <option value="Short (9:16)">Shorts (9:16)</option>
              <option value="Long-Form (16:9)">Long-Form (16:9)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'status')}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="updated">Sort: Recently Updated</option>
              <option value="status">Sort: Pipeline Stage</option>
              <option value="title">Sort: English Title</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No video projects match your current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('All');
                setFormatFilter('All');
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Video Project</th>
                  <th className="py-3 px-4">Format & Category</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Assets Ready</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredProjects.map((project) => {
                  const isSelected = project.id === selectedProjectId;
                  const assetsSummary = [
                    project.scriptVersions.length > 0 ? 'Script' : null,
                    project.voiceover ? 'Audio' : null,
                    project.production.renderedVideoUrl ? 'MP4' : null,
                    project.seo ? 'SEO' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={project.id}
                      onClick={() => onSelectProject(project.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="font-medium font-kannada text-slate-900 truncate">
                          {project.titleKannada}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {project.titleEnglish}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div>{project.format}</div>
                        <div className="text-slate-500 truncate max-w-[200px]">{project.category}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">
                        <span
                          className={
                            project.status === 'Published'
                              ? 'text-emerald-700'
                              : project.status === 'Review' || project.status === 'Approved'
                                ? 'text-amber-700'
                                : 'text-slate-800'
                          }
                        >
                          {project.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 font-mono-tabular">
                        {assetsSummary || 'Needs Script'}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(project.id);
                            onNavigate('scripts');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-100"
                        >
                          Open Studio
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={runningWorkflowId === project.id}
                          onClick={() => handleRunFullPipeline(project.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 disabled:opacity-50"
                          title="Run automated Script -> Voiceover -> FFmpeg Render -> SEO -> Review"
                        >
                          <Play className="w-3 h-3" />
                          {runningWorkflowId === project.id ? 'Running...' : 'Auto-Produce'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(project.id)}
                          className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
