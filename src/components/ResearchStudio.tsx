import React, { useState } from 'react';
import { CalendarPlus, ExternalLink, Sparkles, ArrowRight } from 'lucide-react';
import {
  CONTENT_CATEGORIES,
  type ContentCategory,
  type ResearchIdea,
  type SectionId,
  type StudioState,
  type VideoFormat,
  type VideoProject,
} from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ResearchStudio: React.FC<Props> = ({
  state,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [focusCategory, setFocusCategory] = useState<ContentCategory | 'All'>('All');
  const [preferredFormat, setPreferredFormat] = useState<VideoFormat | 'Mixed'>('Mixed');
  const [generating, setGenerating] = useState(false);
  const [filterCat, setFilterCat] = useState<ContentCategory | 'All'>('All');

  const handleGenerate10 = async () => {
    setGenerating(true);
    try {
      const res = await apiFetch<{ ideas: ResearchIdea[]; groundingSources: any[] }>(
        '/api/research/generate',
        {
          method: 'POST',
          body: JSON.stringify({ focusCategory, preferredFormat }),
        },
      );
      await onRefresh();
      onBanner(
        'success',
        `Generated ${res.ideas.length} unique Kannada topic ideas${res.groundingSources.length ? ` grounded with ${res.groundingSources.length} web sources` : ''}.`,
      );
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handlePromoteToProject = async (idea: ResearchIdea) => {
    try {
      const project = await apiFetch<VideoProject>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          titleKannada: idea.titleKannada,
          titleEnglish: idea.titleEnglish,
          category: idea.category,
          format: idea.format,
          researchIdeaId: idea.id,
          hookKannada: idea.suggestedHookKannada,
        }),
      });
      await onRefresh();
      onSelectProject(project.id);
      onNavigate('scripts');
      onBanner('success', 'Topic promoted to Script Generator.');
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handleAssignCalendar = async (idea: ResearchIdea) => {
    const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    try {
      await apiFetch('/api/calendar', {
        method: 'POST',
        body: JSON.stringify({
          date,
          format: idea.format,
          category: idea.category,
          title: idea.titleKannada,
          ideaId: idea.id,
          projectId: idea.promotedProjectId,
          status: 'planned',
        }),
      });
      await onRefresh();
      onBanner('success', `Scheduled "${idea.titleEnglish}" onto Content Calendar (${date}).`);
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const visibleIdeas = state.researchIdeas.filter((i) =>
    filterCat === 'All' ? true : i.category === filterCat,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Search-Grounded Topic Discovery · Anti-Duplication Calendar Check
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            AI Content Research Engine
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Discover Kannada motivational, devotional, and storytelling topics with gap analysis and editorial opportunity scores. Trend analytics are never fabricated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={focusCategory}
            onChange={(e) => setFocusCategory(e.target.value as ContentCategory | 'All')}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="All">All 5 Channel Categories</option>
            {CONTENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={preferredFormat}
            onChange={(e) => setPreferredFormat(e.target.value as VideoFormat | 'Mixed')}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="Mixed">Mixed Shorts & Long-Form</option>
            <option value="Short (9:16)">Shorts Focus (9:16)</option>
            <option value="Long-Form (16:9)">Long-Form Focus (16:9)</option>
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate10}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Researching 10 Kannada Ideas...' : 'Generate 10 Daily Ideas'}
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setFilterCat('All')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            filterCat === 'All' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({state.researchIdeas.length})
        </button>
        {CONTENT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterCat === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat.split(' & ')[0]}
          </button>
        ))}
      </div>

      {/* Ideas Feed */}
      <div className="space-y-4">
        {visibleIdeas.map((idea) => (
          <div
            key={idea.id}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span>{idea.format}</span>
                  <span aria-hidden="true">·</span>
                  <span>{idea.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Competition: {idea.competitionLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{idea.dateAdded}</span>
                </div>
                <h3 className="text-lg font-semibold font-kannada text-slate-900">
                  {idea.titleKannada}
                </h3>
                <p className="text-sm text-slate-600">{idea.titleEnglish}</p>
              </div>

              <div className="flex items-center gap-5 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Relevance</div>
                  <div className="text-base font-semibold font-mono-tabular text-slate-900">
                    {idea.relevanceScore}/100
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Interest</div>
                  <div className="text-base font-semibold font-mono-tabular text-slate-900">
                    {idea.audienceInterestScore}/100
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Opportunity</div>
                  <div className="text-base font-semibold font-mono-tabular text-amber-700">
                    {idea.opportunityScore}/100
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">Why it fits & Gap Analysis: </span>
                {idea.rationale} {idea.gapAnalysis}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Opening Kannada Hook: </span>
                <span className="font-kannada text-slate-800">{idea.suggestedHookKannada}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-xs text-slate-500">
                Keywords: {idea.targetKeywords.join(' · ')}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {idea.groundingSources.slice(0, 2).map((src, idx) => (
                  <a
                    key={idx}
                    href={src.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 underline mr-2"
                  >
                    Source {idx + 1}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => handleAssignCalendar(idea)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  {idea.calendarAssignedDate ? `Scheduled (${idea.calendarAssignedDate})` : 'Add to Calendar'}
                </button>
                <button
                  type="button"
                  onClick={() => handlePromoteToProject(idea)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 whitespace-nowrap"
                >
                  {idea.promotedProjectId ? 'Create New Script Variant' : 'Send to Script Studio'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
