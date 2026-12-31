import React, { useState, useEffect } from 'react';
import { StudioPiece, StudioSpecField } from '../../types';
import { Modal } from '../common/Modal';
import { NumericInput } from '../common/NumericInput';
import { ImageUploader } from './ImageUploader';
import { Plus, Trash2, Loader2, Camera, Type, Calendar, Scale, ChevronUp, ChevronDown } from 'lucide-react';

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
  const [basePrice, setBasePrice] = useState<string>('');
  const [regularPrice, setRegularPrice] = useState<string>('');
  const [badge, setBadge] = useState<string>('');
  const [enableBulkDiscount, setEnableBulkDiscount] = useState<boolean>(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [specFields, setSpecFields] = useState<StudioSpecField[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const BUILTIN_FIELDS: Array<{ id: 'photo' | 'name' | 'date' | 'weight'; defaultLabel: string; type: StudioSpecField['type']; icon: 'camera' | 'type' | 'calendar' | 'scale' }> = [
    { id: 'photo', defaultLabel: 'Photo Upload', type: 'photo', icon: 'camera' },
    { id: 'name', defaultLabel: 'Name', type: 'text', icon: 'type' },
    { id: 'date', defaultLabel: 'Date', type: 'date', icon: 'calendar' },
    { id: 'weight', defaultLabel: 'Birth Weight', type: 'weight', icon: 'scale' }
  ];
  const BUILTIN_IDS = new Set(['photo', 'name', 'date', 'weight']);

  useEffect(() => {
    if (!isOpen) return;
    if (piece) {
      setTitle(piece.title || '');
      setCategory(piece.category || 'Varmala Frames');
      setShortDescription(piece.shortDescription || '');
      setStatus(piece.status === 'published' ? 'published' : 'draft');
      setBasePrice(piece.basePrice ? String(piece.basePrice) : '');
      setRegularPrice(piece.regularPrice ? String(piece.regularPrice) : '');
      setBadge(piece.badge && piece.badge !== 'Fixed Price' && piece.badge !== 'Quote on review' ? piece.badge : '');
      setEnableBulkDiscount(Boolean(piece.enableBulkDiscount));
      setPhotos(Array.isArray(piece.photos) ? piece.photos : []);
      setSpecFields(Array.isArray(piece.specFields) ? piece.specFields : []);
    } else {
      setTitle('');
      setCategory('Varmala Frames');
      setShortDescription('');
      setStatus('draft');
      setBasePrice('');
      setRegularPrice('');
      setBadge('');
      setEnableBulkDiscount(false);
      setPhotos([]);
      setSpecFields([]);
    }
    setFormError('');
  }, [isOpen, piece]);

  if (!isOpen) return null;

  const toggleBuiltinField = (builtin: typeof BUILTIN_FIELDS[number]) => {
    setSpecFields((prev) => {
      const exists = prev.some((f) => f.id === builtin.id);
      if (exists) {
        return prev.filter((f) => f.id !== builtin.id);
      }
      return [
        ...prev,
        {
          id: builtin.id,
          label: builtin.defaultLabel,
          type: builtin.type,
          required: false,
          placeholder: '',
          options: []
        }
      ];
    });
  };

  const moveSpecField = (idx: number, direction: -1 | 1) => {
    setSpecFields((prev) => {
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const FIELD_TYPE_LABELS: Record<StudioSpecField['type'], string> = {
    text: 'Short Text',
    textarea: 'Long Note',
    select: 'Dropdown',
    photo: 'Photo',
    date: 'Date',
    weight: 'Weight Wheel'
  };

  const updateFieldById = (id: string, patch: Partial<StudioSpecField>) => {
    setSpecFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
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
    const parsedPrice = Math.max(0, Number(basePrice) || 0);
    const parsedMrp = regularPrice.trim() !== '' ? Math.max(0, Number(regularPrice) || 0) : 0;
    if (status === 'published' && parsedPrice <= 0) {
      setFormError('Please enter a valid price greater than ₹0 before publishing.');
      return;
    }
    const cleanSpecs = specFields
      .map((f) => ({ ...f, label: f.label.trim(), placeholder: (f.placeholder || '').trim() }))
      .filter((f) => f.label.length > 0);
    const cleanBadge = badge.trim();

    setIsSaving(true);
    try {
      await onSave({
        id: piece?.id,
        title: title.trim(),
        category: category.trim() || 'Varmala Frames',
        shortDescription: shortDescription.trim(),
        photos,
        status,
        basePrice: parsedPrice,
        regularPrice: parsedMrp > 0 ? parsedMrp : null,
        badge: cleanBadge,
        priceLabel: cleanBadge,
        enableBulkDiscount,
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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={piece ? 'Edit Studio Piece' : 'Add Studio Piece'}
      maxWidth="2xl"
      noBodyPadding
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 rounded-xl border border-[#e6e2d8] text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 transition-colors cursor-pointer active:scale-95"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="studio-piece-form"
            disabled={isSaving || !title.trim()}
            className="h-9 px-6 rounded-xl text-xs font-bold text-[#1c1b18] bg-[#cda851] hover:bg-[#dfc27d] transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-2 disabled:opacity-50 disabled:pointer-events-none"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{piece ? 'Save Changes' : 'Save Studio Piece'}</span>
          </button>
        </>
      }
    >
      <form id="studio-piece-form" onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 text-[#1c1b18] bg-white">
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

          {/* Pricing & Offers */}
          <div className="space-y-3 p-3.5 rounded-xl bg-[#faf8f5] border border-[#e6e2d8]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#1c1b18]">Pricing &amp; Offers</p>
              {(() => {
                const sell = Number(basePrice) || 0;
                const mrp = Number(regularPrice) || 0;
                if (sell > 0 && mrp > sell) {
                  const pct = Math.round(((mrp - sell) / mrp) * 100);
                  return (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      {pct}% OFF
                    </span>
                  );
                }
                return null;
              })()}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1c1b18] mb-1">Selling Price (₹) *</label>
                <NumericInput
                  min={0}
                  value={basePrice === '' ? '' : Number(basePrice)}
                  onValueChange={(val) => setBasePrice(String(val))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs font-mono focus:ring-2 focus:ring-[#cda851] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1c1b18] mb-1">MRP / Compare-at Price (₹, optional)</label>
                <NumericInput
                  min={0}
                  value={regularPrice === '' ? '' : Number(regularPrice)}
                  onValueChange={(val) => setRegularPrice(String(val))}
                  placeholder="Leave blank for no MRP"
                  className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs font-mono focus:ring-2 focus:ring-[#cda851] outline-none"
                />
              </div>
            </div>
            {(Number(regularPrice) || 0) > 0 && (Number(regularPrice) || 0) <= (Number(basePrice) || 0) && (
              <p className="text-[11px] font-medium text-amber-700">
                MRP must be higher than Selling Price to show a discount and strikethrough.
              </p>
            )}
            <div>
              <label className="block text-xs font-bold text-[#1c1b18] mb-1">Label / Badge (optional)</label>
              <input
                type="text"
                maxLength={40}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="e.g. New, Bestseller, Limited — leave blank for no badge"
                className="w-full h-10 px-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
              />
            </div>
            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={enableBulkDiscount}
                onChange={(e) => setEnableBulkDiscount(e.target.checked)}
                className="mt-0.5 rounded border-gray-300"
              />
              <div>
                <span className="block text-xs font-bold text-[#1c1b18]">Enable Bulk Discounts (&ldquo;Buy More, Save More&rdquo;)</span>
                <span className="block text-[11px] text-gray-500">When OFF (default), 3+ quantity stays at the regular selling price.</span>
              </div>
            </label>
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

          {/* Photos (Reusing Catalogue ImageUploader) */}
          <div className="pt-2 border-t border-[#f0ece3]">
            <ImageUploader
              images={photos}
              mainImage={photos[0] || ''}
              onImagesChange={(imgs, main) => {
                const ordered = main && imgs.includes(main)
                  ? [main, ...imgs.filter((u) => u !== main)]
                  : imgs;
                setPhotos(ordered.slice(0, 8));
              }}
            />
          </div>

          {/* Personalization & Custom Order Fields */}
          <div className="space-y-3 pt-2 border-t border-[#e6e2d8]">
            <div>
              <p className="text-xs font-bold text-[#1c1b18]">Customer Personalization Fields</p>
              <p className="text-[11px] text-gray-500">
                Turn fields on or off per piece. Fixed-price pieces with all fields off open checkout immediately.
              </p>
            </div>

            {/* Built-in Photo / Name / Date Quick Toggles */}
            <div className="grid grid-cols-1 gap-2">
              {BUILTIN_FIELDS.map((builtin) => {
                const activeField = specFields.find((f) => f.id === builtin.id);
                const enabled = Boolean(activeField);
                return (
                  <div
                    key={builtin.id}
                    className={`p-2.5 rounded-xl border transition-colors ${
                      enabled ? 'bg-white border-[#cda851]/60' : 'bg-[#faf8f5] border-[#e6e2d8]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1c1b18] cursor-pointer min-w-[110px]">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleBuiltinField(builtin)}
                          className="rounded border-gray-300"
                        />
                        {builtin.icon === 'camera' && <Camera className="w-3.5 h-3.5 text-[#cda851]" />}
                        {builtin.icon === 'type' && <Type className="w-3.5 h-3.5 text-[#cda851]" />}
                        {builtin.icon === 'calendar' && <Calendar className="w-3.5 h-3.5 text-[#cda851]" />}
                        {builtin.icon === 'scale' && <Scale className="w-3.5 h-3.5 text-[#cda851]" />}
                        <span>{builtin.defaultLabel.replace(' Upload', '')}</span>
                      </label>

                      {enabled && activeField && (
                        <>
                          <input
                            type="text"
                            value={activeField.label}
                            onChange={(e) => updateFieldById(builtin.id, { label: e.target.value })}
                            placeholder={builtin.defaultLabel}
                            aria-label={`${builtin.defaultLabel} label`}
                            className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg border border-[#e6e2d8] text-xs outline-none focus:ring-1 focus:ring-[#cda851]"
                          />
                          {builtin.type === 'text' && (
                            <input
                              type="text"
                              value={activeField.placeholder || ''}
                              onChange={(e) => updateFieldById(builtin.id, { placeholder: e.target.value })}
                              placeholder="Placeholder (e.g. Enter name)"
                              aria-label={`${builtin.defaultLabel} placeholder`}
                              className="flex-1 min-w-[150px] h-8 px-2.5 rounded-lg border border-[#e6e2d8] text-xs outline-none focus:ring-1 focus:ring-[#cda851]"
                            />
                          )}
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeField.required}
                              onChange={(e) => updateFieldById(builtin.id, { required: e.target.checked })}
                              className="rounded border-gray-300"
                            />
                            Required
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Field Order (Shown to Customer) */}
            {specFields.length > 0 && (
              <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] space-y-2">
                <div>
                  <p className="text-[11px] font-bold text-[#1c1b18]">Active Field Order (Shown to Customer)</p>
                  <p className="text-[10.5px] text-gray-500">Use ↑ / ↓ to arrange the exact top-to-bottom order customers see.</p>
                </div>
                <div className="space-y-1.5">
                  {specFields.map((field, idx) => {
                    const labelText = field.label.trim() || 'Untitled Field';
                    return (
                      <div
                        key={`order-${field.id}`}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-white border border-[#e6e2d8]"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#031a38] text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {field.type === 'photo' && <Camera className="w-3.5 h-3.5 text-[#cda851] shrink-0" />}
                          {field.type === 'text' && <Type className="w-3.5 h-3.5 text-[#cda851] shrink-0" />}
                          {field.type === 'date' && <Calendar className="w-3.5 h-3.5 text-[#cda851] shrink-0" />}
                          {field.type === 'weight' && <Scale className="w-3.5 h-3.5 text-[#cda851] shrink-0" />}
                          <span className="text-xs font-semibold text-[#1c1b18] truncate">{labelText}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#f4f2ed] text-[#484f5c] text-[10px] font-medium shrink-0">
                            {FIELD_TYPE_LABELS[field.type] || field.type}
                          </span>
                          {field.required && (
                            <span className="px-1.5 py-0.5 rounded bg-[#fdf1ef] text-[#9e3322] text-[10px] font-semibold shrink-0">
                              Required
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveSpecField(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move ${labelText} up`}
                            className="w-8 h-8 rounded-lg border border-[#e6e2d8] bg-white hover:bg-[#faf8f5] hover:border-[#cda851] text-[#1c1b18] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSpecField(idx, 1)}
                            disabled={idx === specFields.length - 1}
                            aria-label={`Move ${labelText} down`}
                            className="w-8 h-8 rounded-lg border border-[#e6e2d8] bg-white hover:bg-[#faf8f5] hover:border-[#cda851] text-[#1c1b18] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <p className="text-[11px] font-bold text-[#1c1b18]">Additional Custom Fields</p>
              <button
                type="button"
                onClick={addSpecField}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#e6e2d8] hover:border-[#cda851] text-xs font-bold text-[#1c1b18] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </div>

            {specFields.filter((f) => !BUILTIN_IDS.has(f.id)).length === 0 ? (
              <p className="text-[11px] text-gray-400 italic">No additional custom fields configured yet.</p>
            ) : (
              <div className="space-y-2">
                {specFields.map((field, idx) => {
                  if (BUILTIN_IDS.has(field.id)) return null;
                  return (
                  <div key={field.id} className="p-3 rounded-xl bg-white border border-[#e6e2d8] space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateSpecField(idx, { label: e.target.value })}
                        placeholder="Field label (e.g. Frame Size, Engraving)"
                        className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[#e6e2d8] text-xs outline-none focus:ring-1 focus:ring-[#cda851]"
                      />
                      <select
                        value={field.type}
                        onChange={(e) => updateSpecField(idx, { type: e.target.value as StudioSpecField['type'] })}
                        className="h-9 px-2.5 rounded-lg border border-[#e6e2d8] text-xs bg-white outline-none"
                      >
                        <option value="text">Short Text</option>
                        <option value="textarea">Long Note</option>
                        <option value="select">Dropdown</option>
                        <option value="date">Date</option>
                        <option value="weight">Weight (kg / g Wheel)</option>
                        <option value="photo">Photo</option>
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
                  );
                })}
              </div>
            )}
          </div>

      </form>
    </Modal>
  );
};
