import React, { useState, useEffect, useRef } from 'react';
import {
  Images,
  Plus,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Smartphone,
  Monitor,
  Play,
  Pause
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../services/supabaseClient';
import { storageService } from '../../services/storageService';
import { useStore } from '../../context/StoreContext';

export type HeroCtaRoute = 'catalog' | 'custom-studio' | 'product' | 'home' | 'orders';

export interface HeroSlide {
  id: string;
  imageUrl: string;
  mobileImageUrl?: string;
  headline: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaRoute: HeroCtaRoute;
  ctaParam?: string;
  active: boolean;
  sortOrder: number;
}

export interface HeroCarouselConfig {
  enabled: boolean;
  autoPlayMs: number;
  slides: HeroSlide[];
  updated_at?: string;
}

const ALLOWED_ROUTES: HeroCtaRoute[] = ['catalog', 'custom-studio', 'product', 'home', 'orders'];
const MAX_SLIDES = 8;
const AUTOPLAY_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '4s', value: 4000 },
  { label: '5s', value: 5000 },
  { label: '7s', value: 7000 },
  { label: '10s', value: 10000 }
];
const CATALOG_CATEGORIES = [
  { label: 'All Products', value: 'all' },
  { label: 'Clear Resin Kits', value: 'casting' },
  { label: 'Silicone Moulds', value: 'molds' },
  { label: 'Flower Keepsakes', value: 'keepsakes' },
  { label: 'Pigments & Foils', value: 'pigments' },
  { label: 'Accessories & Tools', value: 'accessories' }
];

function createEmptySlide(sortOrder: number): HeroSlide {
  return {
    id: `slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    imageUrl: '',
    mobileImageUrl: '',
    headline: '',
    subtitle: '',
    ctaLabel: 'Shop Catalogue',
    ctaRoute: 'catalog',
    ctaParam: 'all',
    active: true,
    sortOrder
  };
}

function normalizeSlide(raw: any, idx: number): HeroSlide {
  const route = ALLOWED_ROUTES.includes(raw?.ctaRoute) ? (raw.ctaRoute as HeroCtaRoute) : 'catalog';
  return {
    id: String(raw?.id || `slide_${idx + 1}`),
    imageUrl: String(raw?.imageUrl || '').trim(),
    mobileImageUrl: String(raw?.mobileImageUrl || '').trim(),
    headline: String(raw?.headline || '').slice(0, 90),
    subtitle: String(raw?.subtitle || '').slice(0, 160),
    ctaLabel: String(raw?.ctaLabel ?? '').slice(0, 30),
    ctaRoute: route,
    ctaParam: String(raw?.ctaParam || (route === 'catalog' ? 'all' : '')).trim(),
    active: raw?.active !== false,
    sortOrder: typeof raw?.sortOrder === 'number' ? raw.sortOrder : idx
  };
}

export const HeroCarouselManager: React.FC = () => {
  const { products } = useStore();
  const [enabled, setEnabled] = useState(true);
  const [autoPlayMs, setAutoPlayMs] = useState(5000);
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'warn'; text: string } | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const desktopFileRef = useRef<HTMLInputElement>(null);
  const mobileFileRef = useRef<HTMLInputElement>(null);
  const uploadTargetSlideRef = useRef<{ id: string; field: 'imageUrl' | 'mobileImageUrl' } | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadFromSupabase = async () => {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase
          .from('settings')
          .select('value, updated_at')
          .eq('key', 'hero_carousel')
          .maybeSingle();

        if (!mounted) return;
        if (error) {
          setStatusMsg({ type: 'error', text: `Failed to load hero carousel: ${error.message}` });
        } else if (data?.value && typeof data.value === 'object') {
          const val = data.value as Partial<HeroCarouselConfig>;
          setEnabled(val.enabled !== false);
          const rawAuto = Number(val.autoPlayMs);
          setAutoPlayMs([0, 4000, 5000, 7000, 10000].includes(rawAuto) ? rawAuto : 5000);
          const loadedSlides = Array.isArray(val.slides)
            ? val.slides.slice(0, MAX_SLIDES).map((s, i) => normalizeSlide(s, i)).sort((a, b) => a.sortOrder - b.sortOrder)
            : [];
          setSlides(loadedSlides);
          if (loadedSlides.length > 0) setSelectedSlideId(loadedSlides[0].id);
        }
      } catch (err: any) {
        if (mounted) {
          setStatusMsg({ type: 'error', text: err?.message || 'Unable to load hero carousel config.' });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadFromSupabase();
    return () => {
      mounted = false;
    };
  }, []);

  const selectedSlide = slides.find((s) => s.id === selectedSlideId) || slides[0] || null;
  const activeCount = slides.filter((s) => s.active).length;

  const updateSlide = (id: string, patch: Partial<HeroSlide>) => {
    setSlides((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleAddSlide = () => {
    if (slides.length >= MAX_SLIDES) {
      setStatusMsg({ type: 'warn', text: `Maximum of ${MAX_SLIDES} slides reached.` });
      return;
    }
    const next = createEmptySlide(slides.length);
    setSlides((prev) => [...prev, next]);
    setSelectedSlideId(next.id);
    setStatusMsg(null);
  };

  const handleDuplicateSlide = (slide: HeroSlide) => {
    if (slides.length >= MAX_SLIDES) {
      setStatusMsg({ type: 'warn', text: `Maximum of ${MAX_SLIDES} slides reached.` });
      return;
    }
    const copy: HeroSlide = {
      ...slide,
      id: `slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      headline: `${slide.headline} (Copy)`.slice(0, 90),
      sortOrder: slides.length
    };
    setSlides((prev) => [...prev, copy]);
    setSelectedSlideId(copy.id);
  };

  const handleDeleteSlide = (id: string) => {
    setSlides((prev) => {
      const remaining = prev.filter((s) => s.id !== id).map((s, idx) => ({ ...s, sortOrder: idx }));
      if (selectedSlideId === id) {
        setSelectedSlideId(remaining[0]?.id || null);
      }
      return remaining;
    });
    setConfirmDeleteId(null);
  };

  const handleMoveSlide = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next.map((s, idx) => ({ ...s, sortOrder: idx }));
    });
  };

  const triggerUpload = (slideId: string, field: 'imageUrl' | 'mobileImageUrl') => {
    uploadTargetSlideRef.current = { id: slideId, field };
    if (field === 'imageUrl') {
      desktopFileRef.current?.click();
    } else {
      mobileFileRef.current?.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = uploadTargetSlideRef.current;
    e.target.value = '';
    if (!file || !target) return;

    setUploadingKey(`${target.id}:${target.field}`);
    setStatusMsg(null);
    try {
      const url = await storageService.uploadFile(file);
      updateSlide(target.id, { [target.field]: url });
      setStatusMsg({ type: 'success', text: `Uploaded ${target.field === 'imageUrl' ? 'desktop' : 'mobile'} banner image.` });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Image upload failed. Please retry.' });
    } finally {
      setUploadingKey(null);
      uploadTargetSlideRef.current = null;
    }
  };

  const handlePushToStorefront = async () => {
    setStatusMsg(null);

    const normalizedSlides = slides.map((s, idx) => ({
      ...s,
      headline: s.headline.trim().slice(0, 90),
      subtitle: (s.subtitle || '').trim().slice(0, 160),
      ctaLabel: (s.ctaLabel || '').trim().slice(0, 30),
      imageUrl: s.imageUrl.trim(),
      mobileImageUrl: (s.mobileImageUrl || '').trim(),
      ctaRoute: ALLOWED_ROUTES.includes(s.ctaRoute) ? s.ctaRoute : 'catalog',
      ctaParam: (s.ctaParam || '').trim(),
      sortOrder: idx
    }));

    const invalidActive = normalizedSlides.find((s) => s.active && (!s.imageUrl || !s.headline));
    if (invalidActive) {
      setSelectedSlideId(invalidActive.id);
      setStatusMsg({
        type: 'error',
        text: 'Every active slide requires both an Image URL and a Headline before pushing live.'
      });
      return;
    }

    if (!isSupabaseConfigured) {
      setStatusMsg({ type: 'error', text: 'Supabase is not configured in this environment.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: HeroCarouselConfig = {
      enabled,
      autoPlayMs,
      slides: normalizedSlides,
      updated_at: nowIso
    };

    setSaving(true);
    try {
      const { error } = await supabase
        .from('settings')
        .upsert(
          {
            key: 'hero_carousel',
            value: payload,
            updated_at: nowIso
          },
          { onConflict: 'key' }
        );

      if (error) {
        setStatusMsg({ type: 'error', text: `Save failed: ${error.message}` });
        return;
      }

      setSlides(normalizedSlides);
      if (enabled && normalizedSlides.filter((s) => s.active).length === 0) {
        setStatusMsg({
          type: 'warn',
          text: 'Saved! Warning: 0 active slides — storefront will safely show the default hero.'
        });
      } else {
        setStatusMsg({
          type: 'success',
          text: `Hero carousel pushed live (${normalizedSlides.filter((s) => s.active).length} active slide${normalizedSlides.filter((s) => s.active).length === 1 ? '' : 's'}).`
        });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Unexpected error saving hero carousel.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="luxury-card p-5 sm:p-6 space-y-5">
      <input
        ref={desktopFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={mobileFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e6e2d8] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#faf8f5] text-[#cda851] border border-[#e6e2d8]">
            <Images className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base text-[#1c1b18]">
              Hero Carousel Manager
            </h3>
            <p className="text-xs text-gray-500">
              Control homepage banner slides, order, auto-play timing, and CTAs (max {MAX_SLIDES} slides)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-gray-500 font-medium">Auto-play:</span>
            <select
              aria-label="Auto-play interval"
              value={autoPlayMs}
              onChange={(e) => setAutoPlayMs(Number(e.target.value))}
              className="h-9 px-2.5 rounded-xl border border-[#e6e2d8] bg-[#faf8f5] text-xs font-semibold text-[#1c1b18] outline-none focus:ring-2 focus:ring-[#cda851]"
            >
              {AUTOPLAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setEnabled((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              enabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
            }`}
          >
            {enabled ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{enabled ? 'Carousel Enabled' : 'Paused (Fallback Hero)'}</span>
          </button>
        </div>
      </div>

      {/* Status Alert */}
      {statusMsg && (
        <div
          className={`flex items-start gap-2 p-3 rounded-xl text-xs border ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusMsg.type === 'warn'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="font-medium">{statusMsg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 justify-center text-xs text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#cda851]" />
          <span>Loading hero carousel configuration...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Slides List */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Slides ({slides.length}/{MAX_SLIDES}) • {activeCount} Active
              </span>
              <button
                type="button"
                onClick={handleAddSlide}
                disabled={slides.length >= MAX_SLIDES}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#cda851] text-[#1c1b18] text-xs font-bold hover:bg-[#dfc27d] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Slide</span>
              </button>
            </div>

            {slides.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-[#e6e2d8] bg-[#faf8f5] text-center space-y-2">
                <p className="text-xs font-semibold text-[#1c1b18]">No custom hero slides configured</p>
                <p className="text-[11px] text-gray-500">
                  The storefront safely shows the default hero slide until you add and push slides here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {slides.map((slide, idx) => {
                  const isSelected = selectedSlide?.id === slide.id;
                  return (
                    <div
                      key={slide.id}
                      onClick={() => setSelectedSlideId(slide.id)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#faf8f5] border-[#cda851] ring-1 ring-[#cda851]/40'
                          : 'bg-white border-[#e6e2d8] hover:border-[#cda851]/50'
                      }`}
                    >
                      <div className="w-14 h-12 rounded-lg overflow-hidden bg-[#1c1b18] border border-[#e6e2d8] shrink-0 flex items-center justify-center">
                        {slide.imageUrl ? (
                          <img src={slide.imageUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Images className="w-4 h-4 text-gray-400" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-[#cda851]">#{idx + 1}</span>
                          <p className="text-xs font-bold text-[#1c1b18] truncate">
                            {slide.headline || 'Untitled Slide'}
                          </p>
                        </div>
                        <p className="text-[10px] text-gray-500 truncate">
                          {slide.active ? 'Active' : 'Hidden'} • {slide.ctaRoute}
                          {slide.ctaParam ? `:${slide.ctaParam}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleMoveSlide(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-gray-500 hover:text-[#1c1b18] disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveSlide(idx, 1)}
                          disabled={idx === slides.length - 1}
                          className="p-1 text-gray-500 hover:text-[#1c1b18] disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSlide(slide.id, { active: !slide.active })}
                          className={`p-1 rounded cursor-pointer ${
                            slide.active ? 'text-emerald-600 hover:bg-emerald-50' : 'text-gray-400 hover:bg-gray-100'
                          }`}
                          title={slide.active ? 'Hide slide' : 'Show slide'}
                        >
                          {slide.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateSlide(slide)}
                          disabled={slides.length >= MAX_SLIDES}
                          className="p-1 text-gray-500 hover:text-[#cda851] disabled:opacity-30 cursor-pointer"
                          title="Duplicate slide"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === slide.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteSlide(slide.id)}
                            className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(slide.id)}
                            className="p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                            title="Delete slide"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Slide Editor + Live Preview */}
          <div className="lg:col-span-7 space-y-4">
            {selectedSlide ? (
              <div className="p-4 rounded-2xl border border-[#e6e2d8] bg-[#faf8f5] space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1c1b18]">
                    Editing Slide #{slides.findIndex((s) => s.id === selectedSlide.id) + 1}
                  </span>
                  <div className="inline-flex rounded-lg border border-[#e6e2d8] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('desktop')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'desktop' ? 'bg-[#1c1b18] text-[#cda851]' : 'text-gray-500'
                      }`}
                    >
                      <Monitor className="w-3 h-3" />
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('mobile')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'mobile' ? 'bg-[#1c1b18] text-[#cda851]' : 'text-gray-500'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      Mobile
                    </button>
                  </div>
                </div>

                {/* Live Mini Preview */}
                <div className="flex justify-center">
                  <div
                    className={`relative rounded-xl overflow-hidden bg-[#0d0d12] border border-[#e6e2d8] shadow-sm ${
                      previewMode === 'mobile' ? 'w-56 aspect-square flex items-end' : 'w-full h-40 flex items-center'
                    }`}
                  >
                    {(previewMode === 'mobile' && selectedSlide.mobileImageUrl
                      ? selectedSlide.mobileImageUrl
                      : selectedSlide.imageUrl) ? (
                      <img
                        src={
                          previewMode === 'mobile' && selectedSlide.mobileImageUrl
                            ? selectedSlide.mobileImageUrl
                            : selectedSlide.imageUrl
                        }
                        alt="Preview"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-gray-500 text-[11px]">
                        Upload an image to preview
                      </div>
                    )}
                    <div
                      className={`absolute inset-0 ${
                        previewMode === 'mobile'
                          ? 'bg-gradient-to-t from-[#0a0a0f] via-[#0a0a0f]/80 to-transparent'
                          : 'bg-gradient-to-r from-[#0a0a0f] via-[#0a0a0f]/85 to-transparent'
                      }`}
                    />
                    <div className="relative z-10 p-4 max-w-sm space-y-1.5 text-white">
                      <p className="font-serif font-bold text-sm leading-tight line-clamp-2">
                        {selectedSlide.headline || 'Slide Headline'}
                      </p>
                      {selectedSlide.subtitle && (
                        <p className="text-[10px] text-white/85 leading-snug line-clamp-2">
                          {selectedSlide.subtitle}
                        </p>
                      )}
                      {selectedSlide.ctaLabel && (
                        <span className="inline-block mt-1 px-2.5 py-1 rounded-md bg-white text-[#031a38] text-[9px] font-bold uppercase tracking-wider">
                          {selectedSlide.ctaLabel} →
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Desktop & Mobile Image Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-gray-700">
                      Desktop Image URL *
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={selectedSlide.imageUrl}
                        onChange={(e) => updateSlide(selectedSlide.id, { imageUrl: e.target.value })}
                        placeholder="https://..."
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                      />
                      <button
                        type="button"
                        onClick={() => triggerUpload(selectedSlide.id, 'imageUrl')}
                        disabled={uploadingKey === `${selectedSlide.id}:imageUrl`}
                        className="px-2.5 h-9 rounded-lg bg-[#1c1b18] text-[#cda851] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                        title="Upload image"
                      >
                        {uploadingKey === `${selectedSlide.id}:imageUrl` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-gray-700">
                      Mobile Image URL (optional)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={selectedSlide.mobileImageUrl || ''}
                        onChange={(e) => updateSlide(selectedSlide.id, { mobileImageUrl: e.target.value })}
                        placeholder="Optional 1:1 / portrait URL"
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                      />
                      <button
                        type="button"
                        onClick={() => triggerUpload(selectedSlide.id, 'mobileImageUrl')}
                        disabled={uploadingKey === `${selectedSlide.id}:mobileImageUrl`}
                        className="px-2.5 h-9 rounded-lg bg-white border border-[#e6e2d8] text-[#1c1b18] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer hover:bg-gray-50 disabled:opacity-60"
                        title="Upload mobile image"
                      >
                        {uploadingKey === `${selectedSlide.id}:mobileImageUrl` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Headline & Subtitle */}
                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">Headline *</label>
                      <span className="text-[10px] text-gray-400">{selectedSlide.headline.length}/90</span>
                    </div>
                    <input
                      type="text"
                      maxLength={90}
                      value={selectedSlide.headline}
                      onChange={(e) => updateSlide(selectedSlide.id, { headline: e.target.value })}
                      placeholder="e.g. Handcrafted Keepsakes & Studio Supplies"
                      className="w-full h-9 px-3 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">Subtitle (optional)</label>
                      <span className="text-[10px] text-gray-400">{(selectedSlide.subtitle || '').length}/160</span>
                    </div>
                    <input
                      type="text"
                      maxLength={160}
                      value={selectedSlide.subtitle || ''}
                      onChange={(e) => updateSlide(selectedSlide.id, { subtitle: e.target.value })}
                      placeholder="Short plain-English description"
                      className="w-full h-9 px-3 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                    />
                  </div>
                </div>

                {/* CTA Label & Destination */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-gray-700">CTA Label</label>
                      <span className="text-[10px] text-gray-400">{(selectedSlide.ctaLabel || '').length}/30</span>
                    </div>
                    <input
                      type="text"
                      maxLength={30}
                      value={selectedSlide.ctaLabel || ''}
                      onChange={(e) => updateSlide(selectedSlide.id, { ctaLabel: e.target.value })}
                      placeholder="Leave blank to hide"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">Destination</label>
                    <select
                      value={selectedSlide.ctaRoute}
                      onChange={(e) => {
                        const route = e.target.value as HeroCtaRoute;
                        updateSlide(selectedSlide.id, {
                          ctaRoute: route,
                          ctaParam: route === 'catalog' ? 'all' : ''
                        });
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                    >
                      <option value="catalog">Catalogue</option>
                      <option value="custom-studio">Custom Studio</option>
                      <option value="product">Specific Product</option>
                      <option value="home">Home</option>
                      <option value="orders">My Orders</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      {selectedSlide.ctaRoute === 'catalog'
                        ? 'Category'
                        : selectedSlide.ctaRoute === 'product'
                        ? 'Product / Piece ID'
                        : 'Parameter'}
                    </label>
                    {selectedSlide.ctaRoute === 'catalog' ? (
                      <select
                        value={selectedSlide.ctaParam || 'all'}
                        onChange={(e) => updateSlide(selectedSlide.id, { ctaParam: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                      >
                        {CATALOG_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    ) : selectedSlide.ctaRoute === 'product' ? (
                      <input
                        list="hero-product-ids"
                        type="text"
                        value={selectedSlide.ctaParam || ''}
                        onChange={(e) => updateSlide(selectedSlide.id, { ctaParam: e.target.value })}
                        placeholder="e.g. vk-cat-res-301"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                      />
                    ) : (
                      <input
                        type="text"
                        disabled
                        value="—"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#e6e2d8] bg-gray-100 text-xs text-gray-400"
                      />
                    )}
                    <datalist id="hero-product-ids">
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-2xl border border-dashed border-[#e6e2d8] bg-[#faf8f5] text-center text-xs text-gray-500">
                Select or add a slide on the left to edit and preview it.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={handlePushToStorefront}
                disabled={saving}
                className="interactive-btn px-5 h-10 rounded-xl bg-[#1c1b18] text-[#cda851] text-xs font-bold hover:bg-[#2d2a24] transition-all inline-flex items-center gap-2 cursor-pointer active:scale-95 shadow-sm disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? 'Pushing Live...' : 'Push to Live Storefront'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
