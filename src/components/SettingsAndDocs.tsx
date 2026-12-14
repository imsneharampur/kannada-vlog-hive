import React, { useState } from 'react';
import { Download, Save, Shield } from 'lucide-react';
import type { ProviderTier, StudioSettings, StudioState, UserRole } from '../types.ts';
import { apiFetch } from '../lib/api.ts';
import { DeploymentGuideTab } from './DeploymentGuideTab.tsx';

interface Props {
  state: StudioState;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SettingsAndDocsView: React.FC<Props> = ({ state, onRefresh, onBanner }) => {
  const [tab, setTab] = useState<'settings' | 'deploy' | 'costs' | 'docs'>('settings');
  const [settings, setSettings] = useState<StudioSettings>(state.settings);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      await onRefresh();
      onBanner('success', 'Studio settings, provider tier, and cost controls saved.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Pluggable AI Providers · Budget Controls · RBAC · Architecture Docs
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Settings, Cost Controls & Documentation
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {([
            { id: 'settings', label: 'Studio Settings' },
            { id: 'deploy', label: '24/7 Deployment Guide' },
            { id: 'costs', label: 'Cost Ledger' },
            { id: 'docs', label: 'Architecture & Guides' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Pluggable Providers & Cost Tier
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cost Control Tier
              </label>
              <select
                value={settings.providerTier}
                onChange={(e) => setSettings({ ...settings, providerTier: e.target.value as ProviderTier })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="free">Free / Minimal Investment (Gemini Free Tier + Local FFmpeg)</option>
                <option value="low-cost">Low-Cost Pay-As-You-Go (~$0.01–$0.05/video)</option>
                <option value="premium">Premium High-Volume Production</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                LLM Provider (Research, Kannada Scripts, SEO)
              </label>
              <select
                value={settings.llmProvider}
                onChange={(e) => setSettings({ ...settings, llmProvider: e.target.value as any })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="gemini-4-hydrogen">Gemini Flash (gemini-4-hydrogen · Recommended)</option>
                <option value="gemini-3.5-flash-lite">Gemini Flash Lite (gemini-3.5-flash-lite · Lowest Cost)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Voiceover TTS Provider
              </label>
              <select
                value={settings.ttsProvider}
                onChange={(e) => setSettings({ ...settings, ttsProvider: e.target.value as any })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="free-neural-tts">Free Neural Kannada TTS ($0 · No API Key · Sapna/Gagan)</option>
                <option value="gemini-3.8-flash-lite-tts">Gemini Free-Tier TTS (gemini-3.8-flash-lite-tts)</option>
                <option value="custom-tts">Free Self-Hosted Clone (Colab / HF Spaces · CUSTOM_TTS_URL)</option>
                <option value="elevenlabs-clone">ElevenLabs Voice Clone (Optional Paid API)</option>
                <option value="browser-speech">Browser Speech Only (Zero Server Calls)</option>
              </select>
            </div>

            {settings.ttsProvider === 'elevenlabs-clone' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default ElevenLabs Cloned Voice ID (Non-secret)
                </label>
                <input
                  type="text"
                  value={settings.elevenLabsVoiceId || ''}
                  onChange={(e) => setSettings({ ...settings, elevenLabsVoiceId: e.target.value })}
                  placeholder="Voice ID from ElevenLabs VoiceLab"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly AI Spend Cap (USD)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={settings.monthlyBudgetUsd}
                onChange={(e) => setSettings({ ...settings, monthlyBudgetUsd: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Current month spend: ${state.currentMonthSpendUsd.toFixed(4)} USD. Calls stop automatically if cap is reached.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-[11px] text-slate-600">
              <div className="font-semibold text-slate-800">Server Environment Readiness (Configured via .env)</div>
              <div>
                Gemini API: {state.geminiConfigured ? 'Ready' : 'Not set'} · ElevenLabs Key:{' '}
                {state.elevenLabsConfigured ? 'Ready' : 'Not set'} · Custom TTS:{' '}
                {state.customTtsConfigured ? 'Ready' : 'Not set'} · YouTube 24/7 Refresh Token:{' '}
                {state.youtubeRefreshConfigured ? 'Ready' : 'Not set'}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Publishing Safety, 24/7 Scheduler, RBAC & Backups
            </h2>

            <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100">
              <div>
                <div className="text-xs font-semibold text-slate-900">Require Human Approval Queue</div>
                <div className="text-xs text-slate-500">
                  Every video must be manually approved before YouTube publishing.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.requireHumanApproval}
                onChange={(e) => setSettings({ ...settings, requireHumanApproval: e.target.checked })}
                className="w-4 h-4 accent-amber-700 mt-1"
              />
            </div>

            <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100">
              <div>
                <div className="text-xs font-semibold text-slate-900">Enable Automatic Publishing</div>
                <div className="text-xs text-slate-500">
                  Explicit opt-in: allows scheduled pipeline runs to publish without manual click.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPublishEnabled}
                onChange={(e) => setSettings({ ...settings, autoPublishEnabled: e.target.checked })}
                className="w-4 h-4 accent-amber-700 mt-1"
              />
            </div>

            <div className="flex items-start justify-between gap-4 py-2 border-b border-slate-100">
              <div>
                <div className="text-xs font-semibold text-slate-900">Enable 24/7 Background Scheduler</div>
                <div className="text-xs text-slate-500">
                  Polls every 60s on always-on hosts to run daily Kannada research and auto-upload due Scheduled videos (requires YOUTUBE_REFRESH_TOKEN for unattended live uploads).
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.scheduler24x7Enabled}
                onChange={(e) => setSettings({ ...settings, scheduler24x7Enabled: e.target.checked })}
                className="w-4 h-4 accent-amber-700 mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-slate-500" />
                  Active RBAC Studio Role
                </span>
              </label>
              <select
                value={settings.activeRole}
                onChange={(e) => setSettings({ ...settings, activeRole: e.target.value as UserRole })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Owner">Owner (Full Publish, Billing & Settings)</option>
                <option value="Reviewer">Reviewer (Approve Scripts & Videos)</option>
                <option value="Editor">Editor (Research, Scripts, Render)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Digest Notification Address
              </label>
              <input
                type="email"
                value={settings.emailNotificationAddress}
                onChange={(e) =>
                  setSettings({ ...settings, emailNotificationAddress: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href="/api/backup/export"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Download Studio Backup (JSON)
              </a>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'deploy' && <DeploymentGuideTab state={state} onBanner={onBanner} />}

      {tab === 'costs' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">AI & API Cost Tracking Ledger</h2>
              <p className="text-xs text-slate-500">
                Estimated cost per Short: ~$0.01–$0.04 · Estimated cost per Long-Form: ~$0.04–$0.12 (Local FFmpeg rendering = $0.00)
              </p>
            </div>
            <div className="text-sm font-mono-tabular font-semibold text-slate-900">
              Month Total: ${state.currentMonthSpendUsd.toFixed(5)}
            </div>
          </div>
          {state.costLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No billable AI calls recorded yet this month. Run Research, Script, Voiceover, or SEO to log token estimates.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Operation</th>
                  <th className="py-2.5 px-4">Provider</th>
                  <th className="py-2.5 px-4 text-right">Est. USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.costLogs.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                      {new Date(c.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900">{c.operation}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{c.provider}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-900">
                      ${c.estimatedUsd.toFixed(6)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'docs' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6 text-sm text-slate-700 leading-relaxed">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              1. Architecture & Technology Stack
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              React 19 + TypeScript + Vite + Tailwind CSS frontend served alongside an Express Node.js backend (`server.ts`) running server-side `@google/genai`, local FFmpeg 4.4 with Noto Sans/Serif Kannada fonts, atomic JSON database (`data/studio-db.json` + `data/media/`), a 60-second background scheduler, and official YouTube Data API v3 / Analytics v2 proxies.
            </p>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h2 className="text-lg font-semibold text-slate-900">
              2. 100% Free ($0/Month) Automation Tools Built In
            </h2>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 list-disc pl-5">
              <li>
                <strong>Free Research, Kannada Scripts &amp; SEO:</strong> Uses Google Gemini API Free Tier (<code>GEMINI_API_KEY</code>) within quota limits.
              </li>
              <li>
                <strong>Free Unlimited Kannada Voiceovers:</strong> Built-in <strong>Free Neural Kannada TTS</strong> (<code>kn-IN-SapnaNeural</code> Female &amp; <code>kn-IN-GaganNeural</code> Male via <code>msedge-tts</code> + Google TTS fallback) runs at $0.00 with no API key required.
              </li>
              <li>
                <strong>Free Custom Voice (2 Zero-Cost Options):</strong> Either record/upload your voice in Voiceover Studio and attach it directly to FFmpeg, or run the included <code>scripts/free_voice_clone_server.py</code> on a free Google Colab T4 GPU / Hugging Face Space and set <code>CUSTOM_TTS_URL</code>.
              </li>
              <li>
                <strong>Free Video Editing &amp; Subtitles:</strong> Local FFmpeg renders 1080×1920 Shorts &amp; 1920×1080 Long-Form MP4s with burned-in Noto Kannada subtitles and soothing ambient drones at $0.00.
              </li>
            </ul>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h2 className="text-lg font-semibold text-slate-900">
              3. Free 24/7 Deployment Options ($0/Month)
            </h2>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 list-disc pl-5">
              <li>
                <strong>Best Free Forever Host — Oracle Cloud Always Free Arm VM:</strong> 4 OCPUs, 24 GB RAM, and 200 GB SSD never sleep and run the included <code>Dockerfile</code> + FFmpeg + 60-second scheduler 24/7 for $0.
              </li>
              <li>
                <strong>Free Container + GitHub Actions Cron:</strong> Deploy the <code>Dockerfile</code> on a free Hugging Face Docker Space or Render Free Web Service, then enable the included <code>.github/workflows/free-24x7-cron.yml</code> workflow (with <code>STUDIO_APP_URL</code> and <code>CRON_SECRET</code>) to trigger <code>POST /api/scheduler/tick</code> every hour for $0.
              </li>
              <li>
                <strong>Free Unattended YouTube Auth:</strong> Create free OAuth 2.0 credentials in Google Cloud Console and add <code>YOUTUBE_CLIENT_ID</code>, <code>YOUTUBE_CLIENT_SECRET</code>, and <code>YOUTUBE_REFRESH_TOKEN</code> to <code>.env</code>.
              </li>
            </ul>
            <pre className="mt-3 p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto">
{`# Free 24/7 Self-Hosted Docker Run (e.g. Oracle Always Free VM or Home PC/Laptop)
docker build -t kannada-vlog-hive .
docker run -d --name vlog-hive --restart unless-stopped \\
  -p 3000:3000 \\
  -v $(pwd)/data:/app/data \\
  --env-file .env \\
  kannada-vlog-hive`}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
