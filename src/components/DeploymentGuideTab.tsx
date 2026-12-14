import React, { useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import type { StudioState } from '../types.ts';

interface Props {
  state: StudioState;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type PlatformId = 'render' | 'railway' | 'huggingface';

interface ConfigTemplate {
  id: string;
  filename: string;
  label: string;
  description: string;
  content: string;
}

const RENDER_YAML = `services:
  - type: web
    name: kannada-vlog-hive-studio
    runtime: docker
    plan: free
    dockerfilePath: ./Dockerfile
    healthCheckPath: /api/health
    autoDeploy: true
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 10000
      - key: GEMINI_API_KEY
        sync: false
      - key: CRON_SECRET
        generateValue: true
      - key: YOUTUBE_CLIENT_ID
        sync: false
      - key: YOUTUBE_CLIENT_SECRET
        sync: false
      - key: YOUTUBE_REFRESH_TOKEN
        sync: false
      - key: CUSTOM_TTS_URL
        sync: false
      - key: COST_MONTHLY_BUDGET_USD
        value: "15.00"`;

const RAILWAY_TOML = `[build]
builder = "DOCKERFILE"
dockerfilePath = "Dockerfile"

[deploy]
startCommand = "npm start"
healthcheckPath = "/api/health"
healthcheckTimeout = 120
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 5`;

const HF_STUDIO_README = `---
title: The Kannada Vlog Hive Studio
emoji: 🎙️
colorFrom: yellow
colorTo: slate
sdk: docker
app_port: 3000
pinned: false
---

Full-stack AI YouTube Automation Studio (React + Node.js Express + FFmpeg + Free Kannada Neural TTS).
Configure GEMINI_API_KEY, CRON_SECRET, and YOUTUBE_* secrets in Space Settings -> Variables and secrets.`;

const HF_PYTHON_DOCKERFILE = `FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \\
    ffmpeg libsndfile1 git \\
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY free_voice_clone_server.py .
ENV PORT=7860
ENV COQUI_TOS_AGREED=1
EXPOSE 7860

CMD ["python", "free_voice_clone_server.py"]`;

const HF_PYTHON_REQUIREMENTS = `fastapi>=0.115.0
uvicorn>=0.32.0
pydantic>=2.9.0
TTS>=0.22.0
soundfile>=0.12.1`;

const HF_PYTHON_README = `---
title: Kannada Voice Clone TTS Server
emoji: 🗣️
colorFrom: amber
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

Self-hosted free Python FastAPI XTTS-v2 voice cloning backend for The Kannada Vlog Hive.
Point CUSTOM_TTS_URL in your Studio Space to: https://<your-hf-username>-kannada-voice-clone.hf.space/tts`;

const GITHUB_CRON_YML = `name: Free 24x7 Kannada Vlog Hive Automation

on:
  schedule:
    # Runs every hour for $0/month on GitHub Actions
    - cron: '15 * * * *'
  workflow_dispatch:

jobs:
  trigger-studio-scheduler:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger 24/7 Studio Research & Scheduled Upload Tick
        run: |
          if [ -z "\${{ secrets.STUDIO_APP_URL }}" ]; then
            echo "Set STUDIO_APP_URL repository secret"
            exit 0
          fi
          curl -fsS -X POST "\${{ secrets.STUDIO_APP_URL }}/api/scheduler/tick" \\
            -H "Authorization: Bearer \${{ secrets.CRON_SECRET }}" \\
            -H "Content-Type: application/json"`;

const ENV_TEMPLATE = `GEMINI_API_KEY=
YOUTUBE_CLIENT_ID=
YOUTUBE_CLIENT_SECRET=
YOUTUBE_REFRESH_TOKEN=
CUSTOM_TTS_URL=
CRON_SECRET=
COST_MONTHLY_BUDGET_USD=15.00`;

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const DeploymentGuideTab: React.FC<Props> = ({ state, onBanner }) => {
  const [platform, setPlatform] = useState<PlatformId>('render');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onBanner('success', `Copied ${label} to clipboard.`);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onBanner('error', 'Clipboard copy failed. Use the Download button instead.');
    }
  };

  const templatesByPlatform: Record<PlatformId, ConfigTemplate[]> = {
    render: [
      {
        id: 'render-yaml',
        filename: 'render.yaml',
        label: 'Render Free Blueprint (Already included at repo root)',
        description:
          'Deploys the Node.js + React + FFmpeg Docker service on Render Free tier with /api/health checks and auto-generated CRON_SECRET.',
        content: RENDER_YAML,
      },
      {
        id: 'render-cron',
        filename: 'free-24x7-cron.yml',
        label: 'GitHub Actions Hourly Wakeup (.github/workflows/free-24x7-cron.yml)',
        description:
          'Wakes Render Free tier every hour for $0/month so daily Kannada research and due scheduled uploads run automatically.',
        content: GITHUB_CRON_YML,
      },
    ],
    railway: [
      {
        id: 'railway-toml',
        filename: 'railway.toml',
        label: 'Railway Docker Config (Already included at repo root)',
        description:
          'Configures Dockerfile builds, /api/health readiness checks, and automatic crash restarts on Railway.',
        content: RAILWAY_TOML,
      },
      {
        id: 'railway-env',
        filename: '.env.template',
        label: 'Railway Raw Variables Template',
        description:
          'Paste into Railway Service -> Variables -> Raw Editor, then fill in your API keys and YouTube OAuth refresh token.',
        content: ENV_TEMPLATE,
      },
    ],
    huggingface: [
      {
        id: 'hf-studio-readme',
        filename: 'README.md',
        label: '1. Main Studio Space README.md (Node.js + React + FFmpeg · Free 16 GB RAM)',
        description:
          'Place at the root of a Docker Hugging Face Space to run the studio frontend, Express backend, and FFmpeg renderer on port 3000.',
        content: HF_STUDIO_README,
      },
      {
        id: 'hf-py-dockerfile',
        filename: 'Dockerfile',
        label: '2A. Python Voice Clone Space Dockerfile (Optional Free XTTS-v2)',
        description:
          'Use alongside scripts/free_voice_clone_server.py in a second HF Space to host free voice cloning for CUSTOM_TTS_URL.',
        content: HF_PYTHON_DOCKERFILE,
      },
      {
        id: 'hf-py-reqs',
        filename: 'requirements.txt',
        label: '2B. Python Voice Clone Space requirements.txt',
        description: 'Python dependencies for the FastAPI + Coqui XTTS-v2 voice cloning backend.',
        content: HF_PYTHON_REQUIREMENTS,
      },
      {
        id: 'hf-py-readme',
        filename: 'README-voice-clone.md',
        label: '2C. Python Voice Clone Space README.md (Rename to README.md)',
        description: 'Space metadata exposing port 7860 for the Python voice clone service.',
        content: HF_PYTHON_README,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Architecture Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Free 24/7 Deployment Workbench (Render · Railway · Hugging Face Spaces)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              One container builds the React 19 UI, Express backend, FFmpeg renderer, Kannada Noto fonts, and built-in Free Neural TTS. Optional Python voice cloning runs as a companion service via <code>CUSTOM_TTS_URL</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadTextFile('.env.template', ENV_TEMPLATE)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download .env Template
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <div className="font-semibold text-slate-900">1. Studio Container (Node + React)</div>
            <div className="text-slate-600">
              Uses root <code>Dockerfile</code>. Serves Vite production build + Express API + FFmpeg + 60s scheduler on dynamic <code>PORT</code>.
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <div className="font-semibold text-slate-900">2. Python Voice Clone (Optional)</div>
            <div className="text-slate-600">
              Uses <code>scripts/free_voice_clone_server.py</code> on HF Spaces or Google Colab, linked via <code>CUSTOM_TTS_URL</code>.
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <div className="font-semibold text-slate-900">3. Unattended 24/7 Auth</div>
            <div className="text-slate-600">
              YouTube Refresh Token:{' '}
              <span className={state.youtubeRefreshConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {state.youtubeRefreshConfigured ? 'Configured' : 'Add YOUTUBE_REFRESH_TOKEN'}
              </span>{' '}
              · Scheduler:{' '}
              <span className="font-medium text-slate-900">
                {state.settings.scheduler24x7Enabled ? 'Enabled' : 'Disabled in Settings'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Platform Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'render', label: 'Render (Free Blueprint)' },
          { id: 'railway', label: 'Railway (Docker + Volume)' },
          { id: 'huggingface', label: 'Hugging Face Spaces (Node + Python)' },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPlatform(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              platform === item.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Step-by-step instructions per platform */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        {platform === 'render' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Option 1: Deploy on Render Free Tier ($0/Month)
                </h3>
                <p className="text-xs text-slate-500">
                  Includes one-click Blueprint detection via <code>render.yaml</code> already saved in the project root.
                </p>
              </div>
              <span className="text-xs font-medium text-amber-700">Free Docker Web Service + Hourly GitHub Cron</span>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-5 leading-relaxed">
              <li>
                Push this project to a GitHub repository (<code>render.yaml</code>, <code>Dockerfile</code>, and <code>.github/workflows/free-24x7-cron.yml</code> are already included).
              </li>
              <li>
                In the Render Dashboard, click <strong>New + &rarr; Blueprint</strong>, connect your GitHub repository, and Render will automatically read <code>render.yaml</code>.
              </li>
              <li>
                When prompted for secrets, paste <code>GEMINI_API_KEY</code> (free tier), plus <code>YOUTUBE_CLIENT_ID</code>, <code>YOUTUBE_CLIENT_SECRET</code>, and <code>YOUTUBE_REFRESH_TOKEN</code> for automated YouTube uploads.
              </li>
              <li>
                Wait for the Docker build to finish and verify <code>https://your-service.onrender.com/api/health</code> returns <code>{'{ "ok": true }'}</code>.
              </li>
              <li>
                <strong>Keep 24/7 Automation Running on Render Free:</strong> Render Free spins down after 15 minutes of inactivity. Copy your Render URL and auto-generated <code>CRON_SECRET</code> into your GitHub Repo &rarr; <strong>Settings &rarr; Secrets and variables &rarr; Actions</strong> as <code>STUDIO_APP_URL</code> and <code>CRON_SECRET</code>. GitHub Actions will wake your server every hour for free.
              </li>
              <li>
                <strong>Important Free-Tier Storage Note:</strong> Render Free uses ephemeral disk (files reset on redeploy). Export backups regularly via <strong>Settings &rarr; Download Studio Backup (JSON)</strong>, or attach a Render Persistent Disk at <code>/app/data</code> if you upgrade later.
              </li>
            </ol>
          </div>
        )}

        {platform === 'railway' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Option 2: Deploy on Railway (Always-On Docker + Persistent Volume)
                </h3>
                <p className="text-xs text-slate-500">
                  Uses <code>railway.toml</code> and <code>Dockerfile</code> with native persistent disk support so your database and rendered MP4s survive restarts.
                </p>
              </div>
              <span className="text-xs font-medium text-amber-700">Always-On Container · Mount /app/data</span>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-5 leading-relaxed">
              <li>
                Push the repository to GitHub (<code>railway.toml</code> and <code>Dockerfile</code> are already configured at the root).
              </li>
              <li>
                In Railway, click <strong>New Project &rarr; Deploy from GitHub repo</strong> and select your repository. Railway automatically builds using <code>Dockerfile</code>.
              </li>
              <li>
                Open your service&apos;s <strong>Volumes</strong> tab and add a Volume mounted at <code>/app/data</code>. This permanently persists <code>studio-db.json</code>, your voice samples, and rendered MP4/MP3 files.
              </li>
              <li>
                In <strong>Variables &rarr; Raw Editor</strong>, paste the template below and fill in <code>GEMINI_API_KEY</code> and your YouTube OAuth refresh credentials (leave <code>PORT</code> unset or set to <code>3000</code>, then expose port 3000 in <strong>Settings &rarr; Networking &rarr; Generate Domain</strong>).
              </li>
              <li>
                In your deployed app, open <strong>Settings</strong>, enable <strong>Enable 24/7 Background Scheduler</strong>, and click <strong>Save Settings</strong>. Railway stays awake continuously so the 60-second scheduler runs nonstop.
              </li>
              <li>
                <strong>Note on Free Quota:</strong> Railway&apos;s Trial gives $5 of free usage credit; after the trial ends, Hobby tier ($5/mo) or Oracle Cloud Always Free Arm VM ($0 forever) keeps always-on volumes running without interruption.
              </li>
            </ol>
          </div>
        )}

        {platform === 'huggingface' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Option 3: Deploy on Hugging Face Spaces (Free 16 GB RAM Docker + Python Voice Clone)
                </h3>
                <p className="text-xs text-slate-500">
                  Run the main Node.js/React/FFmpeg studio in one free Space, and optionally run the Python XTTS-v2 voice clone server in a second free Space.
                </p>
              </div>
              <span className="text-xs font-medium text-amber-700">100% Free CPU Basic · 16 GB RAM</span>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 list-decimal pl-5 leading-relaxed">
              <li>
                Create a new Space at Hugging Face &rarr; <strong>SDK: Docker (Blank)</strong> &rarr; Hardware: <strong>CPU Basic (2 vCPU · 16 GB RAM · Free)</strong>.
              </li>
              <li>
                Push this repository to the Space&apos;s Git remote and add the YAML frontmatter from Template 1 below to the top of your Space&apos;s <code>README.md</code> (sets <code>app_port: 3000</code>).
              </li>
              <li>
                Open Space <strong>Settings &rarr; Variables and secrets</strong> and add <code>GEMINI_API_KEY</code>, <code>CRON_SECRET</code>, <code>YOUTUBE_CLIENT_ID</code>, <code>YOUTUBE_CLIENT_SECRET</code>, and <code>YOUTUBE_REFRESH_TOKEN</code>.
              </li>
              <li>
                <strong>Optional Free Python Voice Clone Space:</strong> Create a second Docker Space using Template 2A (<code>Dockerfile</code>), Template 2B (<code>requirements.txt</code>), Template 2C (<code>README.md</code>), and <code>scripts/free_voice_clone_server.py</code>. Once running, copy its URL (<code>https://&lt;user&gt;-&lt;space&gt;.hf.space/tts</code>) into your main Studio Space&apos;s <code>CUSTOM_TTS_URL</code> secret.
              </li>
              <li>
                <strong>Keep Running 24/7:</strong> Free HF Spaces sleep after 48 hours of zero traffic. Enable <code>.github/workflows/free-24x7-cron.yml</code> in GitHub with <code>STUDIO_APP_URL</code> pointing to <code>https://&lt;user&gt;-&lt;studio&gt;.hf.space</code> so hourly scheduler ticks run automatically for $0.
              </li>
            </ol>
          </div>
        )}

        {/* Shared YouTube Refresh Token & 24/7 Checklist */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs text-slate-700">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-amber-700" />
            Required for Unattended 24/7 YouTube Uploads (All Platforms)
          </div>
          <p className="text-slate-600 leading-relaxed">
            Browser access tokens expire in 60 minutes. For 24/7 uploads without signing in again, create an OAuth 2.0 Web Client in Google Cloud Console (enable <strong>YouTube Data API v3</strong> and <strong>YouTube Analytics API</strong>), authorize scopes{' '}
            <code>https://www.googleapis.com/auth/youtube.upload</code> +{' '}
            <code>https://www.googleapis.com/auth/yt-analytics.readonly</code> in Google OAuth Playground with your own Client ID/Secret, and save the resulting{' '}
            <code>YOUTUBE_REFRESH_TOKEN</code> in your host&apos;s Secrets panel.
          </p>
        </div>
      </div>

      {/* One-Click Copy & Download Configuration Templates */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          One-Click Configuration Templates
        </h3>
        <div className="grid grid-cols-1 gap-4">
          {templatesByPlatform[platform].map((tpl) => {
            const isCopied = copiedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{tpl.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{tpl.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(tpl.id, tpl.content, tpl.filename)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {isCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(tpl.filename, tpl.content);
                        onBanner('info', `Downloaded ${tpl.filename}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download {tpl.filename}
                    </button>
                  </div>
                </div>
                <pre className="p-4 bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  {tpl.content}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
