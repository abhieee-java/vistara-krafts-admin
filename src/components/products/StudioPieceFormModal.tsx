import React, { useState, useEffect } from 'react';
import { StudioPiece, StudioSpecField } from '../../types';
import { storageService } from '../../services/storageService';
import { X, UploadCloud, Plus, Trash2, Loader2, Sparkles } from 'lucide-react';

interface StudioPieceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  piece: StudioPiece | null;
  onSave: (payload: Partial<StudioPiece>) => Promise<void>;
}

const STUDIO_CATEGORIES = [
  'Varmala Frames',
  'Baby Keepsakes',
  'Wedding Garlands',
  'Clocks & Trays',
  'Memory Jewellery',
  'Custom Commissions'
];

export const StudioPieceFormModal: React.FC<StudioPieceFormModalProps> = ({
  isOpen,
  onClose,
  piece,
  onSave
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Varmala Frames');
  const [shortDescription, setShortDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [basePrice, setBasePrice] = useState<string>('0');
  const [priceLabel, setPriceLabel] = useState<string>('Quote on review');
  const [photos, setPhotos] = useState<string[]>([]);
  const [specFields, setSpecFields] = useState<StudioSpecField[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (piece) {
      setTitle(piece.title || '');
      setCategory(piece.category || 'Varmala Frames');
      setShortDescription(piece.shortDescription || '');
      setStatus(piece.status === 'published' ? 'published' : 'draft');
      setBasePrice(String(piece.basePrice || 0));
      setPriceLabel(piece.priceLabel || 'Quote on review');
      setPhotos(Array.isArray(piece.photos) ? piece.photos : []);
      setSpecFields(Array.isArray(piece.specFields) ? piece.specFields : []);
    } else {
      setTitle('');
      setCategory('Varmala Frames');
      setShortDescription('');
      setStatus('draft');
      setBasePrice('0');
      setPriceLabel('Quote on review');
      setPhotos([]);
      setSpecFields([]);
    }
    setUrlInput('');
    setFormError('');
  }, [isOpen, piece]);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;
    setIsUploading(true);
    setFormError('');
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, 6)) {
        const publicUrl = await storageService.uploadFile(file);
        if (publicUrl) uploaded.push(publicUrl);
      }
      setPhotos((prev) => [...prev, ...uploaded].slice(0, 8));
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload photo.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const addSpecField = () => {
    setSpecFields((prev) => [
      ...prev,
      {
        id: `spec_${Date.now().toString(36)}_${prev.length + 1}`,
        label: '',
        type: 'text',
        required: false,
        placeholder: '',
        options: []
      }
    ]);
  };

  const updateSpecField = (idx: number, patch: Partial<StudioSpecField>) => {
    setSpecFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const removeSpecField = (idx: number) => {
    setSpecFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim() || title.trim().length < 2) {
      setFormError('Please enter a studio piece title.');
      return;
    }
    const cleanSpecs = specFields
      .map((f) => ({ ...f, label: f.label.trim() }))
      .filter((f) => f.label.length > 0);

    setIsSaving(true);
    try {
      await onSave({
        id: piece?.id,
        title: title.trim(),
        category: category.trim() || 'Varmala Frames',
        shortDescription: shortDescription.trim(),
        photos,
        status,
        basePrice: Math.max(0, Number(basePrice) || 0),
        priceLabel: priceLabel.trim() || (Number(basePrice) > 0 ? 'Custom Piece Price' : 'Quote on review'),
        specFields: cleanSpecs
      });
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save studio piece.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#fdfcf9] border border-[#e6e2d8] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e6e2d8] bg-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#cda851]" />
            <h2 className="font-serif font-bold text-lg text-[#1c1b18]">
              {piece ? 'Edit Studio Piece' : 'Add Studio Piece'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-[#1c1b18] mb-1">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Floral Varmala Teak Frame"
                className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1c1b18] mb-1">Category *</label>
              <select
                value={STUDIO_CATEGORIES.includes(category) ? category : '__custom'}
                onChange={(e) => {
                  if (e.target.value !== '__custom') setCategory(e.target.value);
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
              >
                {STUDIO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1c1b18] mb-1">Short Description</label>
            <textarea
              rows={2}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="Concise description shown on the Custom Studio page and request drawer..."
              className="w-full p-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
            />
          </div>

          {/* Admin-Editable Pricing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-[#1c1b18] mb-1">Price (₹) — 0 for Quote on Review</label>
              <input
                type="number"
                min={0}
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs font-mono focus:ring-2 focus:ring-[#cda851] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1c1b18] mb-1">Price Label</label>
              <input
                type="text"
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="e.g. Fixed Price / Starting from"
                className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
              />
            </div>
          </div>

          {/* Publish State */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-[#e6e2d8]">
            <div>
              <p className="text-xs font-bold text-[#1c1b18]">Visibility State</p>
              <p className="text-[11px] text-gray-500">Draft pieces stay hidden from shoppers until published.</p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#faf8f5] p-1 rounded-xl border border-[#e6e2d8]">
              <button
                type="button"
                onClick={() => setStatus('draft')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  status === 'draft' ? 'bg-amber-100 text-amber-800 shadow-2xs' : 'text-gray-500'
                }`}
              >
                Draft
              </button>
              <button
                type="button"
                onClick={() => setStatus('published')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  status === 'published' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-gray-500'
                }`}
              >
                Published
              </button>
            </div>
          </div>

          {/* Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#1c1b18]">Studio Piece Photos</label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1c1b18] text-[#cda851] text-[11px] font-bold cursor-pointer hover:opacity-90">
                {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                <span>{isUploading ? 'Uploading...' : 'Upload Photos'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Or paste uploaded image URL..."
                className="flex-1 h-9 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-1 focus:ring-[#cda851]"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = urlInput.trim();
                  if (trimmed) {
                    setPhotos((prev) => [...prev, trimmed].slice(0, 8));
                    setUrlInput('');
                  }
                }}
                className="px-3 h-9 rounded-xl border border-[#e6e2d8] bg-white text-xs font-bold text-[#1c1b18] hover:bg-gray-50 cursor-pointer"
              >
                Add URL
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                {photos.map((url, idx) => (
                  <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-[#e6e2d8] bg-white group">
                    <img src={url} alt={`Studio photo ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center text-[10px] cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Configured Specifications */}
          <div className="space-y-2.5 pt-2 border-t border-[#e6e2d8]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[#1c1b18]">Optional Piece Specifications</p>
                <p className="text-[11px] text-gray-500">Shown to shoppers only when requesting this specific piece.</p>
              </div>
              <button
                type="button"
                onClick={addSpecField}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#e6e2d8] hover:border-[#cda851] text-xs font-bold text-[#1c1b18] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </div>

            {specFields.length === 0 ? (
              <p className="text-[11px] text-gray-400 italic">No custom fields configured yet for this piece.</p>
            ) : (
              <div className="space-y-2">
                {specFields.map((field, idx) => (
                  <div key={field.id} className="p-3 rounded-xl bg-white border border-[#e6e2d8] space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateSpecField(idx, { label: e.target.value })}
                        placeholder="Field label (e.g. Frame Size, Baby Name)"
                        className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[#e6e2d8] text-xs outline-none focus:ring-1 focus:ring-[#cda851]"
                      />
                      <select
                        value={field.type}
                        onChange={(e) => updateSpecField(idx, { type: e.target.value as StudioSpecField['type'] })}
                        className="h-9 px-2.5 rounded-lg border border-[#e6e2d8] text-xs bg-white outline-none"
                      >
                        <option value="text">Short Text</option>
                        <option value="textarea">Long Note</option>
                        <option value="select">Options</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) => updateSpecField(idx, { required: e.target.checked })}
                          className="rounded border-gray-300"
                        />
                        Required
                      </label>
                      <button
                        type="button"
                        onClick={() => removeSpecField(idx)}
                        aria-label="Delete field"
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {field.type === 'select' && (
                      <input
                        type="text"
                        value={(field.options || []).join(', ')}
                        onChange={(e) =>
                          updateSpecField(idx, {
                            options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                          })
                        }
                        placeholder="Options separated by commas (e.g. 8x10 inch, 12x16 inch)"
                        className="w-full h-8 px-2.5 rounded-lg border border-[#e6e2d8] text-[11px] outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e6e2d8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-10 rounded-xl border border-[#e6e2d8] bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploading}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#cda851] text-[#1c1b18] text-xs font-bold hover:bg-[#dfc27d] transition-colors shadow-sm cursor-pointer disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{piece ? 'Save Changes' : 'Save Studio Piece'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
