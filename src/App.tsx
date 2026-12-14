import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  Compass,
  DollarSign,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Mic,
  Settings,
  Tag,
  UploadCloud,
  Workflow,
  X,
} from 'lucide-react';
import {
  MonetizationView,
  YouTubeAnalyticsView,
} from './components/AnalyticsAndMonetization.tsx';
import { OverviewAndPipeline } from './components/OverviewAndPipeline.tsx';
import { PublishingManagerView, WorkflowManagerView } from './components/PublishingAndWorkflows.tsx';
import { ResearchStudio } from './components/ResearchStudio.tsx';
import { ScriptStudio } from './components/ScriptStudio.tsx';
import { ContentCalendarView, SeoManagerView } from './components/SeoAndCalendar.tsx';
import { SettingsAndDocsView } from './components/SettingsAndDocs.tsx';
import { ThumbnailStudio } from './components/ThumbnailStudio.tsx';
import { VideoProductionStudio } from './components/VideoProductionStudio.tsx';
import { VoiceoverStudio } from './components/VoiceoverStudio.tsx';
import { apiFetch } from './lib/api.ts';
import type { SectionId, StudioState } from './types.ts';

const NAV_GROUPS: Array<{
  group: string;
  items: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    group: 'Studio',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'research', label: 'AI Content Research', icon: Compass },
      { id: 'scripts', label: 'Script Generator', icon: FileText },
    ],
  },
  {
    group: 'Production',
    items: [
      { id: 'voiceover', label: 'Voiceover Studio', icon: Mic },
      { id: 'video', label: 'Video Production', icon: Film },
      { id: 'thumbnails', label: 'Thumbnail Generator', icon: ImageIcon },
      { id: 'seo', label: 'SEO Manager', icon: Tag },
    ],
  },
  {
    group: 'Distribution',
    items: [
      { id: 'calendar', label: 'Content Calendar', icon: Calendar },
      { id: 'publishing', label: 'Publishing Manager', icon: UploadCloud },
      { id: 'analytics', label: 'YouTube Analytics', icon: BarChart3 },
      { id: 'monetization', label: 'Monetization', icon: DollarSign },
    ],
  },
  {
    group: 'Operations',
    items: [
      { id: 'workflows', label: 'Automation Workflows', icon: Workflow },
      { id: 'settings', label: 'Settings & Docs', icon: Settings },
    ],
  },
];

export default function App() {
  const [state, setState] = useState<StudioState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; msg: string } | null>(
    null,
  );

  const showBanner = useCallback((type: 'success' | 'error' | 'info', msg: string) => {
    setBanner({ type, msg });
    setTimeout(() => {
      setBanner((prev) => (prev?.msg === msg ? null : prev));
    }, 6000);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const next = await apiFetch<StudioState>('/api/studio/state');
      setState(next);
      setLoadError(null);
      setSelectedProjectId((prev) => {
        if (prev && next.projects.some((p) => p.id === prev)) return prev;
        return next.projects[0]?.id || '';
      });
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load studio state');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const activeProject = state?.projects.find((p) => p.id === selectedProjectId) || state?.projects[0];
  const unreadCount = state?.notifications.filter((n) => !n.read).length || 0;
  const currentNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeSection)?.label || 'Overview';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg px-8 py-6 text-sm text-slate-600">
          Loading The Kannada Vlog Hive AI Creator Studio...
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-md space-y-3 text-center">
          <h1 className="text-base font-semibold text-slate-900">Studio Connection Issue</h1>
          <p className="text-xs text-red-600">{loadError || 'Unable to load workspace'}</p>
          <button
            type="button"
            onClick={refreshState}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="text-xs font-semibold tracking-wide text-amber-700">
            AI CREATOR STUDIO
          </div>
          <div className="text-base font-display font-bold text-slate-900 truncate mt-0.5">
            The Kannada Vlog Hive
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group} className="space-y-1">
              <div className="px-2.5 text-[11px] font-semibold text-slate-400 tracking-wide">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-slate-200 text-[11px] text-slate-500">
          <div className="truncate font-medium text-slate-700">
            {state.settings.channelHandle}
          </div>
          <div className="font-mono-tabular mt-0.5">
            Spend: ${state.currentMonthSpendUsd.toFixed(4)} / ${state.settings.monthlyBudgetUsd.toFixed(2)}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-white h-full flex flex-col z-10 border-r border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="text-base font-display font-bold text-slate-900">
                The Kannada Vlog Hive
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <div className="px-2.5 text-[11px] font-semibold text-slate-400">
                    {grp.group}
                  </div>
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveSection(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 text-xs font-medium rounded-md ${
                          active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 truncate">
              <span className="font-semibold text-slate-900">
                THE KANNADA VLOG HIVE – AI CREATOR STUDIO
              </span>
              <span className="mx-2 text-slate-300">/</span>
              <span>{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('workflows')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Bell className="w-3.5 h-3.5" />
              Alerts ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('publishing')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
            >
              Review Queue
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {banner && (
          <div
            className={`px-4 sm:px-8 py-2.5 text-xs font-medium border-b flex items-center justify-between gap-4 ${
              banner.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <span>{banner.msg}</span>
            <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Active Workspace */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewAndPipeline
              state={state}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'research' && (
            <ResearchStudio
              state={state}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'scripts' && (
            <ScriptStudio
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'voiceover' && (
            <VoiceoverStudio
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'video' && (
            <VideoProductionStudio
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'thumbnails' && (
            <ThumbnailStudio
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'seo' && (
            <SeoManagerView
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onNavigate={setActiveSection}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'calendar' && (
            <ContentCalendarView state={state} onRefresh={refreshState} onBanner={showBanner} />
          )}

          {activeSection === 'publishing' && (
            <PublishingManagerView
              state={state}
              project={activeProject}
              onSelectProject={setSelectedProjectId}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'analytics' && <YouTubeAnalyticsView onBanner={showBanner} />}

          {activeSection === 'monetization' && (
            <MonetizationView state={state} onRefresh={refreshState} onBanner={showBanner} />
          )}

          {activeSection === 'workflows' && (
            <WorkflowManagerView
              state={state}
              project={activeProject}
              onRefresh={refreshState}
              onBanner={showBanner}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsAndDocsView state={state} onRefresh={refreshState} onBanner={showBanner} />
          )}
        </main>
      </div>
    </div>
  );
}
