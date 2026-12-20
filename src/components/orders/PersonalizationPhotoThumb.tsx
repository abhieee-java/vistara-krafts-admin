import React, { useState, useEffect, useCallback } from 'react';
import { Download, Maximize2, RefreshCw } from 'lucide-react';
import { PersonalizationEntry } from '../../types';
import { customStudioService } from '../../services/customStudioService';

interface PersonalizationPhotoThumbProps {
  entry: PersonalizationEntry;
  onZoom: (url: string) => void;
  size?: 'sm' | 'md';
}

export const PersonalizationPhotoThumb: React.FC<PersonalizationPhotoThumbProps> = ({
  entry,
  onZoom,
  size = 'sm'
}) => {
  const [signedUrl, setSignedUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>('');
  const path = String(entry.filePath || entry.value || '').trim();

  const loadUrl = useCallback(async () => {
    if (!path) return;
    if (/^https?:\/\//i.test(path) || path.startsWith('data:image/')) {
      setSignedUrl(path);
      setErr('');
      return;
    }
    setLoading(true);
    setErr('');
    try {
      const url = await customStudioService.resolveCustomOrderFileUrl(path);
      setSignedUrl(url);
    } catch (e: any) {
      setErr(e?.message || 'Unable to load photo');
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    loadUrl();
  }, [loadUrl]);

  if (!path) return <span className="text-[11px] text-gray-400 italic">No photo uploaded</span>;

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] text-[11px] text-gray-500">
        <span className={`${size === 'md' ? 'w-16 h-16' : 'w-10 h-10'} rounded-lg bg-[#ece7dc] animate-pulse shrink-0`} />
        <span>Loading photo…</span>
      </div>
    );
  }

  if (err) {
    return (
      <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700">
        <span className="truncate max-w-[160px]">{err}</span>
        <button
          type="button"
          onClick={loadUrl}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-red-200 text-[10px] font-bold text-red-700 hover:bg-red-100 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3 h-3" />
          Retry
        </button>
      </div>
    );
  }

  if (!signedUrl) return null;

  const isMd = size === 'md';
  const safeFilename = `${(entry.label || 'custom-order-photo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;

  return (
    <div className={`inline-flex items-center gap-2.5 p-1.5 rounded-xl bg-white border border-[#e6e2d8] hover:border-[#cda851] transition-colors ${isMd ? 'w-full sm:w-auto' : 'w-fit'}`}>
      <button
        type="button"
        onClick={() => onZoom(signedUrl)}
        className={`relative ${isMd ? 'w-20 h-20' : 'w-11 h-11'} rounded-lg overflow-hidden border border-[#e6e2d8] shrink-0 group cursor-pointer bg-[#faf8f5]`}
        title="Click to enlarge photo"
      >
        <img
          src={signedUrl}
          alt={entry.label || 'Customer uploaded photo'}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
        />
        <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
          <Maximize2 className="w-3.5 h-3.5" />
        </span>
      </button>
      <div className="flex flex-col gap-1 min-w-0 pr-1">
        <span className="text-[11px] font-bold text-[#1c1b18] truncate max-w-[140px]">
          {entry.label || 'Uploaded Photo'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onZoom(signedUrl)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#faf8f5] border border-[#e6e2d8] hover:bg-[#f1ece1] text-[10px] font-bold text-[#1c1b18] cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 text-[#cda851]" />
            View
          </button>
          <a
            href={signedUrl}
            target="_blank"
            rel="noreferrer"
            download={safeFilename}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1c1b18] hover:bg-[#2d2a24] text-[10px] font-bold text-[#cda851]"
          >
            <Download className="w-3 h-3" />
            Save
          </a>
        </div>
      </div>
    </div>
  );
};
