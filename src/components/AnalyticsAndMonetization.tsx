import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, RefreshCw, Save, Sparkles } from 'lucide-react';
import type { MonetizationAssumptions, StudioState } from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface AnalyticsProps {
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const YouTubeAnalyticsView: React.FC<AnalyticsProps> = ({ onBanner }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<{
    summary: string;
    keyWins: string[];
    retentionFixes: string[];
    nextWeekTopicsKannada: string[];
    dataDisclaimer: string;
  } | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/youtube/analytics');
      setData(res);
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const handleGenerateReport = async () => {
    if (!data) return;
    setGeneratingReport(true);
    try {
      const res = await apiFetch<any>('/api/youtube/weekly-report', {
        method: 'POST',
        body: JSON.stringify({
          mode: data.mode,
          totalViews: data.summary.totalViews,
          subscribersGained: data.summary.subscribersGained,
          avgRetentionPct: data.summary.avgRetentionPct,
          ctrPct: data.summary.ctrPct,
          topTopics: (data.videoBreakdown || [])
            .filter((v: any) => v.performanceTag !== 'Retention Drop Alert')
            .map((v: any) => v.title),
          underperformingTopics: (data.videoBreakdown || [])
            .filter((v: any) => v.performanceTag === 'Retention Drop Alert')
            .map((v: any) => v.title),
        }),
      });
      setReport(res);
      onBanner('success', 'Weekly AI growth report generated.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleExportReport = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify({ analytics: data, aiReport: report }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kannada-vlog-hive-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
        Loading channel analytics...
      </div>
    );
  }

  const maxDailyViews = Math.max(
    1,
    ...(data.dailySeries || []).map((d: any) => d.shortsViews + d.longFormViews),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            Actual API Data vs Sandbox Mode · Retention & Growth Diagnostics
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            YouTube Analytics & Growth Engine
          </h1>
          <p className="text-sm text-slate-600">{data.disclaimer}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAnalytics}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            disabled={generatingReport}
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generatingReport ? 'Analyzing...' : 'Weekly AI Report'}
          </button>
        </div>
      </div>

      {data.mode === 'demo' && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Demo / Sandbox Mode Active: </span>
            Metrics below are clearly labelled baseline samples because YouTube OAuth is not connected. Connect your OAuth token in Publishing Manager to fetch live channel metrics.
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Views ({data.mode === 'live' ? 'Live' : 'Demo'})</div>
          <div className="mt-1 text-2xl font-semibold font-mono-tabular text-slate-900">
            {data.summary.totalViews.toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
            Shorts: {data.summary.shortsViews.toLocaleString()} · Long: {data.summary.longFormViews.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Subscribers Gained / Lost</div>
          <div className="mt-1 text-2xl font-semibold font-mono-tabular text-emerald-700">
            +{data.summary.subscribersGained} / -{data.summary.subscribersLost}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
            Net: +{data.summary.subscribersGained - data.summary.subscribersLost}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Watch Hours & Avg Duration</div>
          <div className="mt-1 text-2xl font-semibold font-mono-tabular text-slate-900">
            {data.summary.watchTimeHours} hrs
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
            Avg View: {data.summary.avgViewDurationSec}s · Ret: {data.summary.avgRetentionPct}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Impressions & CTR</div>
          <div className="mt-1 text-2xl font-semibold font-mono-tabular text-slate-900">
            {data.summary.ctrPct}% CTR
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
            {data.summary.impressions.toLocaleString()} impr · {data.summary.returningViewersPct}% returning
          </div>
        </div>
      </div>

      {/* 7-Day Shorts vs Long-Form Views Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            7-Day Views Distribution (Shorts vs Long-Form)
          </h2>
          <div className="text-xs text-slate-500 flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-600 inline-block rounded-sm" /> Shorts Views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-800 inline-block rounded-sm" /> Long-Form Views
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
          {(data.dailySeries || []).map((day: any, idx: number) => {
            const total = day.shortsViews + day.longFormViews;
            const totalPct = Math.round((total / maxDailyViews) * 100);
            const shortsPct = total > 0 ? Math.round((day.shortsViews / total) * totalPct) : 0;
            const longPct = Math.max(0, totalPct - shortsPct);
            return (
              <div key={idx} className="flex flex-col items-center h-full justify-end gap-1.5">
                <div className="text-[11px] font-mono-tabular text-slate-500">
                  {total.toLocaleString()}
                </div>
                <div className="w-full max-w-[44px] flex flex-col justify-end h-28 bg-slate-100 rounded overflow-hidden">
                  <div
                    style={{ height: `${longPct}%` }}
                    className="bg-slate-800 w-full transition-all"
                    title={`Long-Form: ${day.longFormViews}`}
                  />
                  <div
                    style={{ height: `${shortsPct}%` }}
                    className="bg-amber-600 w-full transition-all"
                    title={`Shorts: ${day.shortsViews}`}
                  />
                </div>
                <div className="text-[11px] text-slate-600 truncate w-full text-center">
                  {day.date}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Video Performance Table */}
      {data.videoBreakdown?.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Top Performers & Retention Alerts ({data.mode === 'live' ? 'Live' : 'Demo Sample'})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Video Title</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4 text-right">Views</th>
                  <th className="py-3 px-4 text-right">Retention</th>
                  <th className="py-3 px-4 text-right">CTR</th>
                  <th className="py-3 px-4">Diagnostic</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {data.videoBreakdown.map((v: any) => (
                  <tr key={v.id}>
                    <td className="py-3 px-4 font-kannada text-slate-900">{v.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{v.format}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{v.views.toLocaleString()}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{v.avgRetentionPct}%</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{v.ctrPct}%</td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span
                        className={
                          v.performanceTag === 'Retention Drop Alert'
                            ? 'text-red-600'
                            : 'text-emerald-700'
                        }
                      >
                        {v.performanceTag}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Weekly AI Performance Report */}
      {report && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Weekly AI Performance Report
            </h2>
            <span className="text-xs text-amber-700">{report.dataDisclaimer}</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{report.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">Key Wins</div>
              <ul className="space-y-1 text-slate-600 list-disc pl-4">
                {report.keyWins.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">Retention Fixes</div>
              <ul className="space-y-1 text-slate-600 list-disc pl-4">
                {report.retentionFixes.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900">Next Week Follow-Up Topics</div>
              <ul className="space-y-1 text-slate-800 font-kannada list-disc pl-4">
                {report.nextWeekTopicsKannada.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface MonetizationProps {
  state: StudioState;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const MonetizationView: React.FC<MonetizationProps> = ({
  state,
  onRefresh,
  onBanner,
}) => {
  const [form, setForm] = useState<MonetizationAssumptions>(state.monetization);
  const [saving, setSaving] = useState(false);

  const subProgress = Math.min(100, Math.round((form.currentSubscribers / 1000) * 100));
  const watchProgress = Math.min(100, Math.round((form.currentPublicWatchHours / 4000) * 100));
  const shortsProgress = Math.min(100, Math.round((form.currentShortsViews90d / 10_000_000) * 100));

  const estLongFormAdUsd = (form.monthlyLongFormViews / 1000) * form.avgLongFormRpmUsd;
  const estShortsAdUsd = (form.monthlyShortsViews / 1000) * form.avgShortsRpmUsd;
  const estTotalMonthlyUsd =
    estLongFormAdUsd +
    estShortsAdUsd +
    form.monthlyAffiliateRevenueUsd +
    form.monthlySponsorshipsUsd;

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch('/api/monetization', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      await onRefresh();
      onBanner('success', 'Monetization progress and projection assumptions saved.');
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
            YouTube Partner Program Eligibility · Editable Projections (Estimates Only)
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Monetization & Revenue Management
          </h1>
          <p className="text-sm text-slate-600">
            Track YPP milestones and model conservative revenue scenarios. Projections are mathematical estimates, not guaranteed earnings.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Assumptions'}
        </button>
      </div>

      {/* YPP Progress Bars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-slate-700">YPP Subscribers</span>
            <span className="font-mono-tabular text-slate-900">
              {form.currentSubscribers.toLocaleString()} / 1,000 ({subProgress}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div style={{ width: `${subProgress}%` }} className="h-full bg-amber-600" />
          </div>
          <input
            type="number"
            value={form.currentSubscribers}
            onChange={(e) => setForm({ ...form, currentSubscribers: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-slate-700">Public Watch Hours (365d)</span>
            <span className="font-mono-tabular text-slate-900">
              {form.currentPublicWatchHours.toLocaleString()} / 4,000 ({watchProgress}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div style={{ width: `${watchProgress}%` }} className="h-full bg-slate-900" />
          </div>
          <input
            type="number"
            value={form.currentPublicWatchHours}
            onChange={(e) => setForm({ ...form, currentPublicWatchHours: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="font-medium text-slate-700">Shorts Views (90d Alt Path)</span>
            <span className="font-mono-tabular text-slate-900">
              {form.currentShortsViews90d.toLocaleString()} / 10M ({shortsProgress}%)
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div style={{ width: `${shortsProgress}%` }} className="h-full bg-emerald-600" />
          </div>
          <input
            type="number"
            value={form.currentShortsViews90d}
            onChange={(e) => setForm({ ...form, currentShortsViews90d: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded"
          />
        </div>
      </div>

      {/* Editable Revenue Projection Module */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Editable Monthly Revenue Assumptions (Modelled Estimates)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Projected Monthly Long-Form Views
              </label>
              <input
                type="number"
                value={form.monthlyLongFormViews}
                onChange={(e) => setForm({ ...form, monthlyLongFormViews: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Estimated Long-Form RPM (USD / 1K views)
              </label>
              <input
                type="number"
                step="0.05"
                value={form.avgLongFormRpmUsd}
                onChange={(e) => setForm({ ...form, avgLongFormRpmUsd: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Projected Monthly Shorts Views
              </label>
              <input
                type="number"
                value={form.monthlyShortsViews}
                onChange={(e) => setForm({ ...form, monthlyShortsViews: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Estimated Shorts RPM (USD / 1K views)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.avgShortsRpmUsd}
                onChange={(e) => setForm({ ...form, avgShortsRpmUsd: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Affiliate Books / Spiritual Products (USD)
              </label>
              <input
                type="number"
                value={form.monthlyAffiliateRevenueUsd}
                onChange={(e) =>
                  setForm({ ...form, monthlyAffiliateRevenueUsd: Number(e.target.value) })
                }
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Ethical Brand Collaborations (USD)
              </label>
              <input
                type="number"
                value={form.monthlySponsorshipsUsd}
                onChange={(e) =>
                  setForm({ ...form, monthlySponsorshipsUsd: Number(e.target.value) })
                }
                className="w-full px-3 py-2 font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Projected Monthly Summary</h2>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Est. Long-Form AdSense</span>
              <span className="font-mono-tabular font-medium">${estLongFormAdUsd.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Est. Shorts AdSense</span>
              <span className="font-mono-tabular font-medium">${estShortsAdUsd.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Affiliate Links</span>
              <span className="font-mono-tabular font-medium">
                ${form.monthlyAffiliateRevenueUsd.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Brand Collaborations</span>
              <span className="font-mono-tabular font-medium">
                ${form.monthlySponsorshipsUsd.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between pt-2 text-sm font-semibold text-slate-900">
              <span>Estimated Monthly Total</span>
              <span className="font-mono-tabular text-amber-700">${estTotalMonthlyUsd.toFixed(2)}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Note: Estimates depend on YPP approval, viewer geography (Karnataka vs diaspora), advertiser demand, and original non-reused content compliance. YouTube Shopping unlocks after YPP eligibility thresholds.
          </p>
        </div>
      </div>
    </div>
  );
};
