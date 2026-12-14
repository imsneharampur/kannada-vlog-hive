import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Download, Save } from 'lucide-react';
import type { SectionId, StudioState, ThumbnailVariant, VideoProject } from '../types.ts';
import { apiFetch } from '../lib/api.ts';

interface Props {
  state: StudioState;
  project: VideoProject | undefined;
  onSelectProject: (id: string) => void;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
  onBanner: (type: 'success' | 'error' | 'info', msg: string) => void;
}

function drawThumbnailToCanvas(
  canvas: HTMLCanvasElement,
  variant: ThumbnailVariant,
  imgEl: HTMLImageElement | null,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = 1280;
  const h = 720;
  canvas.width = w;
  canvas.height = h;

  // Base background
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
    const scale = Math.max(w / imgEl.naturalWidth, h / imgEl.naturalHeight);
    const drawW = imgEl.naturalWidth * scale;
    const drawH = imgEl.naturalHeight * scale;
    ctx.drawImage(imgEl, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
  }

  // Contrast scrim tuned to template
  const grad =
    variant.textPosition === 'left'
      ? ctx.createLinearGradient(0, 0, w, 0)
      : ctx.createLinearGradient(0, 0, 0, h);

  if (variant.textPosition === 'left') {
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
    grad.addColorStop(0.58, 'rgba(15, 23, 42, 0.65)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.15)');
  } else {
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.25)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.55)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle editorial border frame
  ctx.strokeStyle = variant.accentColor || '#F59E0B';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Channel brand line
  ctx.font = '600 26px "Bricolage Grotesque", sans-serif';
  ctx.fillStyle = variant.accentColor || '#F59E0B';
  const align = variant.textPosition === 'center' ? 'center' : 'left';
  ctx.textAlign = align;
  const textX = align === 'center' ? w / 2 : 76;

  ctx.fillText('THE KANNADA VLOG HIVE', textX, 92);

  // Wrap Kannada headline cleanly
  const fontFamily =
    variant.template === 'temple-serif'
      ? '"Noto Serif Kannada", serif'
      : '"Noto Sans Kannada", "Baloo Tamma 2", sans-serif';
  ctx.font = `700 72px ${fontFamily}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 16;

  const words = (variant.kannadaHeadline || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  const maxWidth = variant.textPosition === 'left' ? 760 : 1080;

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const startY =
    variant.textPosition === 'bottom'
      ? h - 180 - (lines.length - 1) * 86
      : variant.textPosition === 'center'
        ? h / 2 - ((lines.length - 1) * 86) / 2
        : 280;

  lines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, textX, startY + idx * 88);
  });

  // Subhead
  ctx.shadowBlur = 0;
  ctx.font = '500 32px "DM Sans", sans-serif';
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(
    variant.englishSubhead || '',
    textX,
    startY + Math.min(3, lines.length) * 88 + 22,
  );
}

export const ThumbnailStudio: React.FC<Props> = ({
  state,
  project,
  onSelectProject,
  onNavigate,
  onRefresh,
  onBanner,
}) => {
  const [variants, setVariants] = useState<ThumbnailVariant[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => {
    if (!project) return;
    const baseHeadline = project.seo?.thumbnailText || project.titleKannada.slice(0, 36);
    const existing = project.thumbnails;
    if (existing.length >= 3) {
      setVariants(existing);
    } else {
      const defaults: ThumbnailVariant[] = [
        existing[0] || {
          id: `thumb-${project.id}-a`,
          variantName: 'Saffron Contrast',
          template: 'saffron-bold',
          kannadaHeadline: baseHeadline,
          englishSubhead: project.titleEnglish.slice(0, 42),
          backgroundUrl: state.visualAssets[0]?.url || '',
          accentColor: '#F59E0B',
          textPosition: 'center',
        },
        existing[1] || {
          id: `thumb-${project.id}-b`,
          variantName: 'Sacred Dawn Serif',
          template: 'temple-serif',
          kannadaHeadline: baseHeadline,
          englishSubhead: 'The Kannada Vlog Hive',
          backgroundUrl: state.visualAssets[1]?.url || '',
          accentColor: '#FBBF24',
          textPosition: 'left',
        },
        existing[2] || {
          id: `thumb-${project.id}-c`,
          variantName: 'Minimal Night Slate',
          template: 'night-cinematic',
          kannadaHeadline: baseHeadline,
          englishSubhead: project.category,
          backgroundUrl: state.visualAssets[3]?.url || '',
          accentColor: '#EA580C',
          textPosition: 'bottom',
        },
      ];
      setVariants(defaults);
    }
    setActiveIdx(0);
  }, [project?.id]);

  // Redraw all 3 canvases whenever variants update
  useEffect(() => {
    variants.forEach((variant, idx) => {
      const canvas = canvasRefs.current[idx];
      if (!canvas) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => drawThumbnailToCanvas(canvas, variant, img);
      img.onerror = () => drawThumbnailToCanvas(canvas, variant, null);
      img.src = variant.backgroundUrl;
    });
  }, [variants]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <p className="text-sm text-slate-600">Select a project to design Kannada thumbnails.</p>
      </div>
    );
  }

  const activeVariant = variants[activeIdx];

  const updateActiveVariant = (patch: Partial<ThumbnailVariant>) => {
    setVariants((prev) => prev.map((v, i) => (i === activeIdx ? { ...v, ...patch } : v)));
  };

  const handleSaveThumbnails = async () => {
    setSaving(true);
    try {
      const enriched = variants.map((v, i) => {
        const canvas = canvasRefs.current[i];
        let dataUrl = v.dataUrl;
        if (canvas) {
          try {
            dataUrl = canvas.toDataURL('image/png');
          } catch {
            // Keep existing
          }
        }
        return { ...v, dataUrl };
      });
      await apiFetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          thumbnails: enriched,
          selectedThumbnailId: enriched[activeIdx]?.id,
        }),
      });
      await onRefresh();
      onBanner('success', 'Saved 3 thumbnail variations and selected active cover for publishing.');
    } catch (err: any) {
      onBanner('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPng = (idx: number) => {
    const canvas = canvasRefs.current[idx];
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-thumbnail-v${idx + 1}.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-amber-700">
            3 Variations per Video · True Kannada Typography · 1280×720 PNG Export
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            AI Thumbnail Generator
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
            onClick={() => onNavigate('seo')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-amber-700 rounded-lg hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            Next: SEO Manager
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3 Variations Gallery */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {variants.map((variant, idx) => {
          const isSelected = idx === activeIdx;
          return (
            <div
              key={variant.id}
              onClick={() => setActiveIdx(idx)}
              className={`bg-white border rounded-lg p-3 space-y-3 cursor-pointer transition-colors ${
                isSelected ? 'border-amber-700 ring-1 ring-amber-700' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="aspect-video bg-slate-900 rounded overflow-hidden">
                <canvas
                  ref={(el) => {
                    canvasRefs.current[idx] = el;
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900">
                  {idx + 1}. {variant.variantName}
                </span>
                <div className="flex items-center gap-2">
                  {project.selectedThumbnailId === variant.id && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                      <Check className="w-3 h-3" /> Active
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadPng(idx);
                    }}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PNG
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Manual Thumbnail Editor */}
      {activeVariant && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Edit Variation {activeIdx + 1}: {activeVariant.variantName}
            </h2>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveThumbnails}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save & Set as Active Thumbnail'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kannada Headline Text
              </label>
              <input
                type="text"
                value={activeVariant.kannadaHeadline}
                onChange={(e) => updateActiveVariant({ kannadaHeadline: e.target.value })}
                className="w-full px-3 py-2 text-sm font-kannada border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                English Subhead
              </label>
              <input
                type="text"
                value={activeVariant.englishSubhead}
                onChange={(e) => updateActiveVariant({ englishSubhead: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Background Visual
              </label>
              <select
                value={activeVariant.backgroundUrl}
                onChange={(e) => updateActiveVariant({ backgroundUrl: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {state.visualAssets.map((a) => (
                  <option key={a.id} value={a.url}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Text Placement
              </label>
              <select
                value={activeVariant.textPosition}
                onChange={(e) => updateActiveVariant({ textPosition: e.target.value as any })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="center">Centered Focus</option>
                <option value="left">Left Editorial Split</option>
                <option value="bottom">Bottom Scrim</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Typography Style
              </label>
              <select
                value={activeVariant.template}
                onChange={(e) => updateActiveVariant({ template: e.target.value as any })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="saffron-bold">Noto Sans Bold</option>
                <option value="temple-serif">Noto Serif Devotional</option>
                <option value="night-cinematic">Cinematic High Contrast</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Accent Frame Color
              </label>
              <input
                type="color"
                value={activeVariant.accentColor}
                onChange={(e) => updateActiveVariant({ accentColor: e.target.value })}
                className="w-full h-9 border border-slate-200 rounded-lg cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
