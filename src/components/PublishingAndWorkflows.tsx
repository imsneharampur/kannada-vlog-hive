import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  KeyRound,
  Mail,
  Play,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import type { StudioState, VideoProject } from '../types.ts';
import { apiFetch, getMemoryYouTubeToken, setMemoryYouTubeToken } from '../lib/api.ts';

interface PublishingProps {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const PublishingManagerView: React.FC<PublishingProps> = ({
  state,
  project,
  onSelectProject,
  onRefresh,
  onBanner,
}) => {
  const [tokenInput, setTokenInput] = useState(getMemoryYouTubeToken() || '');
  const [ytStatus, setYtStatus] = useState<{
    mode: 'live' | 'demo';
    connected: boolean;
    channelTitle: string;
    message: string;
  } | null>(null);
  const [publishing, setPublishing] = useState(false);

  const checkYouTubeStatus = async () => {
    try {
      const status = await apiFetch<any>('/api/youtube/status');
      setYtStatus(status);
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  useEffect(() => {
    checkYouTubeStatus();
  }, []);

  const handleConnectToken = async () => {
    setMemoryYouTubeToken(tokenInput);
    await checkYouTubeStatus();
    onBanner('info', tokenInput.trim() ? 'YouTube OAuth Bearer token set in session memory.' : 'Cleared YouTube token (Demo Mode active).');
  };

  const handleApproveVideo = async (p: VideoProject) => {
    try {
      await apiFetch(`/api/projects/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Approved', publishStatus: 'approved' }),
      });
      await onRefresh();
      onBanner('success', `Approved "${p.titleEnglish}" for publishing.`);
    } catch (err: any) {
      onBanner('error', err.message);
    }
  };

  const handlePublish = async (p: VideoProject) => {
    setPublishing(true);
    try {
      const res = await apiFetch<{ mode: 'live' | 'demo'; message: string }>(
        `/api/youtube/publish/${p.id}`,
        { method: 'POST' },
      );
      await onRefresh();
      onBanner('success', res.message);
    } catch (err: any) {
      await onRefresh();
      onBanner('error', err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleUpdatePublishMeta = async (patch: Partial<VideoProject>) => {
    if (!project) return;
    await apiFetch(`/api/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onRefresh();
  };

  const reviewQueue = state.projects.filter((p) =>
    ['Review', 'Approved', 'Scheduled', 'Published'].includes(p.status) || p.publishStatus === 'failed',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Official YouTube Data API v3 · Human-in-the-Loop Approval Gate
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            YouTube Publishing Manager
          </h1>
          <p className="text-sm text-slate-600">
            All videos enter human review before public publishing unless Auto-Publish is explicitly enabled in Settings.
          </p>
        </div>

        <div className="text-xs font-medium">
          {ytStatus?.connected ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Live OAuth Connected: {ytStatus.channelTitle}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <AlertTriangle className="w-4 h-4" />
              Demo / Sandbox Mode (OAuth Not Connected)
            </span>
          )}
        </div>
      </div>

      {/* OAuth Token Connection Box (In-Memory Only) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              YouTube OAuth 2.0 Session Connection
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Scopes: youtube.upload · youtube.readonly · yt-analytics.readonly
          </span>
        </div>
        <p className="text-xs text-slate-600">
          To publish directly to your YouTube channel, paste a valid Google OAuth 2.0 Access Token (stored in browser memory only, never persisted to disk) or set <code className="font-mono">YOUTUBE_ACCESS_TOKEN</code> in server secrets. Without a token, uploads execute as clearly labelled Sandbox Dry-Runs.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Paste Google OAuth 2.0 Bearer Access Token (optional)..."
            className="flex-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
          />
          <button
            type="button"
            onClick={handleConnectToken}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            {tokenInput.trim() ? 'Verify & Connect Token' : 'Use Demo / Sandbox Mode'}
          </button>
        </div>
      </div>

      {/* Selected Project Upload Settings */}
      {project && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Release Settings: <span className="font-kannada">{project.titleKannada}</span>
            </h2>
            <select
              value={project.id}
              onChange={(e) => onSelectProject(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titleEnglish}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Privacy</label>
              <select
                value={project.privacyStatus}
                onChange={(e) => handleUpdatePublishMeta({ privacyStatus: e.target.value as any })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="private">Private (Scheduled / Draft)</option>
                <option value="unlisted">Unlisted (Review Link)</option>
                <option value="public">Public</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">YouTube Category</label>
              <select
                value={project.youtubeCategoryId}
                onChange={(e) => handleUpdatePublishMeta({ youtubeCategoryId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="22">People & Blogs (22)</option>
                <option value="27">Education (27)</option>
                <option value="24">Entertainment (24)</option>
                <option value="1">Film & Storytelling (1)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Playlist Assignment</label>
              <input
                type="text"
                value={project.playlistName}
                onChange={(e) => handleUpdatePublishMeta({ playlistName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Scheduled Publish (Optional)
              </label>
              <input
                type="datetime-local"
                value={project.scheduledFor ? project.scheduledFor.slice(0, 16) : ''}
                onChange={(e) =>
                  handleUpdatePublishMeta({
                    scheduledFor: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                    status: e.target.value ? 'Scheduled' : project.status,
                  })
                }
                className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Human Approval Queue & Upload Tracker */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Human Approval & Publishing Queue
          </h2>
          <span className="text-xs text-slate-500">
            Human Approval Gate: {state.settings.requireHumanApproval && !state.settings.autoPublishEnabled ? 'Enforced' : 'Auto-Publish Enabled'}
          </span>
        </div>

        <div className="divide-y divide-slate-200">
          {reviewQueue.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs text-slate-500">
                  {item.format} · Stage: <span className="font-medium text-slate-900">{item.status}</span> ·{' '}
                  {item.publishMode === 'youtube-api' ? 'Live YouTube API' : 'Sandbox Mode'}
                  {item.youtubeVideoId ? ` · ID: ${item.youtubeVideoId}` : ''}
                </div>
                <div className="font-medium font-kannada text-slate-900">{item.titleKannada}</div>
                {item.lastError && (
                  <div className="text-xs text-red-600">
                    Upload error (retries: {item.retryCount}): {item.lastError}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === 'Review' && (
                  <button
                    type="button"
                    onClick={() => handleApproveVideo(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Approve for Publishing
                  </button>
                )}

                {(item.status === 'Approved' ||
                  item.status === 'Scheduled' ||
                  item.publishStatus === 'failed' ||
                  state.settings.autoPublishEnabled) &&
                  item.status !== 'Published' && (
                    <button
                      type="button"
                      disabled={publishing}
                      onClick={() => handlePublish(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      {ytStatus?.connected
                        ? item.publishStatus === 'failed'
                          ? 'Retry YouTube Upload'
                          : 'Upload to YouTube'
                        : 'Run Sandbox Dry-Run'}
                    </button>
                  )}

                {item.youtubeUrl && (
                  <a
                    href={item.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-amber-700 underline"
                  >
                    View on YouTube
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface WorkflowProps {
  state: StudioState;
  project: VideoProject | undefined;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const WorkflowManagerView: React.FC<WorkflowProps> = ({
  state,
  project,
  onRefresh,
  onBanner,
}) => {
  const [running, setRunning] = useState(false);

  const handleRunPipeline = async (projectId: string) => {
    setRunning(true);
    try {
      await apiFetch(`/api/workflows/run/${projectId}`, { method: 'POST' });
      await onRefresh();
      onBanner('success', 'End-to-end automation workflow executed and paused for human review.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleRetryRun = async (runId: string) => {
    setRunning(true);
    try {
      await apiFetch(`/api/workflows/${runId}/retry`, { method: 'POST' });
      await onRefresh();
      onBanner('success', 'Retried workflow from failed step.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            11-Step Orchestration · Retry Handling · Audit Logs & Notifications
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Automation Workflow Manager
          </h1>
          <p className="text-sm text-slate-600">
            Automate Research → Script → Voiceover → FFmpeg Video → Thumbnails → SEO → Review Gate.
          </p>
        </div>

        {project && (
          <button
            type="button"
            disabled={running}
            onClick={() => handleRunPipeline(project.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running Pipeline...' : `Run Pipeline on "${project.titleEnglish.slice(0, 26)}"`}
          </button>
        )}
      </div>

      {/* Workflow Runs */}
      <div className="space-y-4">
        {state.workflowRuns.map((run) => (
          <div key={run.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500 font-mono-tabular">
                  Run {run.id} · Updated {new Date(run.updatedAt).toLocaleString()}
                </div>
                <h3 className="text-base font-semibold font-kannada text-slate-900">
                  {run.projectTitle}
                </h3>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-xs font-medium ${
                    run.status === 'completed'
                      ? 'text-emerald-700'
                      : run.status === 'failed'
                        ? 'text-red-600'
                        : 'text-amber-700'
                  }`}
                >
                  {run.status.replace(/_/g, ' ').toUpperCase()}
                </span>
                {run.status === 'failed' && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => handleRetryRun(run.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry Failed Step
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {run.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className={`p-2.5 rounded-md border text-xs ${
                    step.status === 'completed'
                      ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
                      : step.status === 'awaiting_approval'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : step.status === 'failed'
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <div className="font-mono-tabular text-[11px] opacity-75">Step {idx + 1}</div>
                  <div className="font-medium truncate mt-0.5">{step.name}</div>
                  <div className="text-[11px] capitalize mt-0.5">{step.status.replace('_', ' ')}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Notification Center + Email Digest Preview + Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-600" />
              <h2 className="text-base font-semibold text-slate-900">In-App Notification Center</h2>
            </div>
            <button
              type="button"
              onClick={handleMarkNotificationsRead}
              className="text-xs font-medium text-amber-700 hover:text-amber-800"
            >
              Mark all read
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {state.notifications.map((n) => (
              <div key={n.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-semibold ${
                      n.type === 'error'
                        ? 'text-red-700'
                        : n.type === 'warning'
                          ? 'text-amber-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {n.title} {!n.read ? '· Unread' : ''}
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {new Date(n.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 text-xs text-slate-500 flex items-center gap-2">
            <Mail className="w-3.5 h-3.5" />
            Daily/Weekly Email Digest Target: {state.settings.emailNotificationAddress} (
            {state.settings.emailDigestEnabled ? 'Enabled' : 'Paused'})
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Security & Pipeline Audit Log</h2>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {state.auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-800">
                    {log.action} · {log.role}
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-slate-600">{log.details}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
