import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, StudioPiece } from '../types';
import { ProductFormModal } from '../components/products/ProductFormModal';
import { StudioPieceFormModal } from '../components/products/StudioPieceFormModal';
import { customStudioService } from '../services/customStudioService';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton, MobileCardSkeleton } from '../components/common/Skeleton';
import {
  Search,
  Plus,
  Copy,
  Edit2,
  Trash2,
  Filter,
  CheckCircle2,
  XCircle,
  Sparkles,
  RefreshCw
} from 'lucide-react';

interface ProductsProps {
  onOpenNewProduct: () => void;
  isCreateModalOpen: boolean;
  setIsCreateModalOpen: (open: boolean) => void;
}

export const Products: React.FC<ProductsProps> = ({
  onOpenNewProduct,
  isCreateModalOpen,
  setIsCreateModalOpen
}) => {
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    duplicateProduct,
    toggleStock,
    refreshFromDb,
    isLoadingDb
  } = useStore();

  const [activeProductsTab, setActiveProductsTab] = useState<'catalogue' | 'custom_studio'>('catalogue');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  // Custom Studio Pieces State
  const [studioPieces, setStudioPieces] = useState<StudioPiece[]>([]);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioSearch, setStudioSearch] = useState('');
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false);
  const [editingStudioPiece, setEditingStudioPiece] = useState<StudioPiece | null>(null);
  const [deletingStudioPieceId, setDeletingStudioPieceId] = useState<string | null>(null);
  const { addToast } = useStore();

  const loadStudioPieces = useCallback(async () => {
    setStudioLoading(true);
    try {
      const list = await customStudioService.listPieces();
      setStudioPieces(list);
    } catch (err: any) {
      addToast(err?.message || 'Unable to load Custom Studio pieces', 'error');
    } finally {
      setStudioLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (activeProductsTab === 'custom_studio') {
      loadStudioPieces();
    }
  }, [activeProductsTab, loadStudioPieces]);

  const filteredStudioPieces = studioPieces.filter((sp) => {
    const q = studioSearch.toLowerCase();
    return (
      !q ||
      sp.title.toLowerCase().includes(q) ||
      sp.category.toLowerCase().includes(q) ||
      sp.shortDescription.toLowerCase().includes(q)
    );
  });

  // Filter products (strictly excludes deleted/archived items)
  const filteredProducts = products.filter((p) => {
    if (p.isActive === false || p.status === 'archived') return false;

    const matchesSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      (p.subtitle && p.subtitle.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Top Level Tabs: Catalogue (Default) vs Custom Studio */}
      <div className="flex items-center gap-2 border-b border-[#e6e2d8] pb-3">
        <button
          type="button"
          onClick={() => setActiveProductsTab('catalogue')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeProductsTab === 'catalogue'
              ? 'bg-[#1c1b18] text-[#cda851] shadow-sm'
              : 'bg-white text-gray-600 border border-[#e6e2d8] hover:bg-gray-50'
          }`}
        >
          Catalogue ({products.filter((p) => p.isActive !== false && p.status !== 'archived').length})
        </button>
        <button
          type="button"
          onClick={() => setActiveProductsTab('custom_studio')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeProductsTab === 'custom_studio'
              ? 'bg-[#1c1b18] text-[#cda851] shadow-sm'
              : 'bg-white text-gray-600 border border-[#e6e2d8] hover:bg-gray-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Custom Studio{studioPieces.length > 0 ? ` (${studioPieces.length})` : ''}</span>
        </button>
      </div>

      {activeProductsTab === 'custom_studio' ? (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={studioSearch}
                onChange={(e) => setStudioSearch(e.target.value)}
                placeholder="Search studio pieces by title or category..."
                className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadStudioPieces}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#e6e2d8] bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${studioLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStudioPiece(null);
                  setIsStudioModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-xl bg-[#cda851] text-[#1c1b18] text-xs font-bold hover:bg-[#dfc27d] transition-colors shadow-sm shrink-0 cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" />
                Add Studio Piece
              </button>
            </div>
          </div>

          {studioLoading && studioPieces.length === 0 ? (
            <div className="space-y-4">
              <div className="md:hidden">
                <MobileCardSkeleton count={3} />
              </div>
              <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden p-2">
                <TableSkeleton rows={4} columns={6} />
              </div>
            </div>
          ) : filteredStudioPieces.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No Studio Pieces Yet"
              description="Add bespoke Custom Studio pieces with uploaded photos, categories, and configurable request fields."
              action={{
                label: 'Add Studio Piece',
                onClick: () => {
                  setEditingStudioPiece(null);
                  setIsStudioModalOpen(true);
                }
              }}
            />
          ) : (
            <>
              {/* Mobile Card List (< 768px) — Matches Catalogue Tab */}
              <div className="md:hidden space-y-3">
                {filteredStudioPieces.map((sp) => {
                  const sellPrice = Number(sp.basePrice || 0);
                  const regPrice = Number(sp.regularPrice || 0);
                  const hasDiscount = sellPrice > 0 && regPrice > sellPrice;
                  const discountPct = hasDiscount ? Math.round(((regPrice - sellPrice) / regPrice) * 100) : 0;
                  const badgeText = String(sp.badge || '').trim();
                  return (
                    <div
                      key={sp.id}
                      className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#e6e2d8] shrink-0 bg-[#faf8f5] flex items-center justify-center">
                          {sp.photos[0] ? (
                            <img src={sp.photos[0]} alt={sp.title} className="w-full h-full object-cover" />
                          ) : (
                            <Sparkles className="w-5 h-5 text-gray-300" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1.5">
                            <h4 className="font-bold text-sm text-[#1c1b18] leading-tight line-clamp-2">
                              {sp.title}
                            </h4>
                            {badgeText && (
                              <span className="shrink-0 text-[9px] font-bold text-[#9e3322] bg-[#9e3322]/10 px-1.5 py-0.5 rounded">
                                {badgeText}
                              </span>
                            )}
                          </div>
                          {sp.shortDescription && (
                            <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">{sp.shortDescription}</p>
                          )}
                          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            <span className="text-[10px] font-semibold text-gray-600">{sp.category}</span>
                            <span className="font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                              {sp.id}
                            </span>
                            {sp.enableBulkDiscount && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[9px] font-semibold">
                                Bulk On
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Price & Customer Fields Summary */}
                      <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs gap-2">
                        <div className="flex items-baseline flex-wrap gap-1.5">
                          <span className="font-bold text-base text-[#1c1b18]">
                            {sellPrice > 0 ? `₹${sellPrice.toLocaleString('en-IN')}` : 'Quote'}
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="text-[10px] text-gray-400 line-through">
                                ₹{regPrice.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                {discountPct}% OFF
                              </span>
                            </>
                          )}
                        </div>
                        <span className="text-[11px] text-gray-500 font-medium shrink-0">
                          {sp.specFields.length === 0 ? 'No extra fields' : `${sp.specFields.length} ${sp.specFields.length === 1 ? 'field' : 'fields'}`}
                        </span>
                      </div>

                      {sp.specFields.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {sp.specFields.map((f) => (
                            <span key={f.id} className="px-2 py-0.5 rounded-full bg-[#faf8f5] border border-[#e6e2d8] text-[10px] font-medium text-gray-700">
                              {f.label}{f.required ? ' *' : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bottom Actions Row: One-tap Publish Toggle & Edit/Delete */}
                      <div className="flex items-center justify-between pt-2 border-t border-gray-100 gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const updated = await customStudioService.savePiece({
                                ...sp,
                                status: sp.status === 'published' ? 'draft' : 'published'
                              });
                              setStudioPieces((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                              addToast(`"${updated.title}" marked as ${updated.status}`);
                            } catch (err: any) {
                              addToast(err?.message || 'Failed to update status', 'error');
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer ${
                            sp.status === 'published'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {sp.status === 'published' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Published</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 text-amber-600" />
                              <span>Draft</span>
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudioPiece(sp);
                              setIsStudioModalOpen(true);
                            }}
                            className="p-2 text-gray-700 hover:text-[#cda851] bg-gray-50 hover:bg-[#cda851]/10 rounded-xl transition-colors cursor-pointer"
                            title="Edit Studio Piece"
                            aria-label="Edit Studio Piece"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStudioPieceId(sp.id)}
                            className="p-2 text-gray-400 hover:text-red-600 bg-gray-50 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                            title="Delete Studio Piece"
                            aria-label="Delete Studio Piece"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Custom Studio Table (>= 768px) — Matches Catalogue Tab */}
              <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#faf8f5] border-b border-[#e6e2d8] text-gray-400 font-bold uppercase text-[10px]">
                        <th className="py-3 px-4 text-left">Custom Product</th>
                        <th className="py-3 px-3 text-left">Category &amp; ID</th>
                        <th className="py-3 px-3 text-right">Selling Price</th>
                        <th className="py-3 px-3 text-left">Customer Fields</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredStudioPieces.map((sp) => {
                        const sellPrice = Number(sp.basePrice || 0);
                        const regPrice = Number(sp.regularPrice || 0);
                        const hasDiscount = sellPrice > 0 && regPrice > sellPrice;
                        const discountPct = hasDiscount ? Math.round(((regPrice - sellPrice) / regPrice) * 100) : 0;
                        const badgeText = String(sp.badge || '').trim();
                        return (
                          <tr key={sp.id} className="interactive-row group">
                            {/* Title & Image */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#e6e2d8] shrink-0 bg-[#faf8f5] flex items-center justify-center">
                                  {sp.photos[0] ? (
                                    <img
                                      src={sp.photos[0]}
                                      alt={sp.title}
                                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300 ease-out"
                                    />
                                  ) : (
                                    <Sparkles className="w-4 h-4 text-gray-300" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-[#1c1b18] truncate max-w-xs">{sp.title}</div>
                                  {sp.shortDescription && (
                                    <div className="text-[11px] text-gray-500 truncate max-w-xs mt-0.5">
                                      {sp.shortDescription}
                                    </div>
                                  )}
                                  {badgeText && (
                                    <span className="inline-block mt-1 text-[9px] font-bold text-[#9e3322] bg-[#9e3322]/10 px-1.5 py-0.5 rounded">
                                      {badgeText}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Category & ID */}
                            <td className="py-3 px-3">
                              <span className="font-semibold text-gray-800">{sp.category}</span>
                              <div className="text-[10px] text-gray-400 font-mono mt-0.5">{sp.id}</div>
                            </td>

                            {/* Selling Price, MRP & Discount */}
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="font-bold text-[#1c1b18]">
                                {sellPrice > 0 ? `₹${sellPrice.toLocaleString('en-IN')}` : 'Quote'}
                              </div>
                              {hasDiscount && (
                                <div className="flex items-center justify-end gap-1 mt-0.5">
                                  <span className="text-[10px] text-gray-400 line-through">
                                    ₹{regPrice.toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded">
                                    {discountPct}% OFF
                                  </span>
                                </div>
                              )}
                              {sp.enableBulkDiscount && (
                                <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[9px] font-semibold">
                                  Bulk Discount On
                                </span>
                              )}
                            </td>

                            {/* Customer Fields */}
                            <td className="py-3 px-3">
                              {sp.specFields.length === 0 ? (
                                <span className="text-gray-400 text-[11px]">No extra fields</span>
                              ) : (
                                <div className="flex flex-wrap gap-1 max-w-[240px]">
                                  {sp.specFields.map((f) => (
                                    <span
                                      key={f.id}
                                      className="px-2 py-0.5 rounded-full bg-[#faf8f5] border border-[#e6e2d8] text-[10px] font-medium text-gray-700"
                                    >
                                      {f.label}{f.required ? ' *' : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* Status Toggle */}
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const updated = await customStudioService.savePiece({
                                      ...sp,
                                      status: sp.status === 'published' ? 'draft' : 'published'
                                    });
                                    setStudioPieces((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                                    addToast(`"${updated.title}" marked as ${updated.status}`);
                                  } catch (err: any) {
                                    addToast(err?.message || 'Failed to update status', 'error');
                                  }
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                                  sp.status === 'published'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                }`}
                                title={sp.status === 'published' ? 'Click to switch to Draft' : 'Click to Publish'}
                              >
                                {sp.status === 'published' ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>Published</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3 h-3 text-amber-600" />
                                    <span>Draft</span>
                                  </>
                                )}
                              </button>
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStudioPiece(sp);
                                    setIsStudioModalOpen(true);
                                  }}
                                  className="p-2 text-gray-600 hover:text-[#cda851] hover:bg-[#cda851]/10 rounded-lg transition-colors cursor-pointer"
                                  title="Edit Studio Piece"
                                  aria-label="Edit Studio Piece"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingStudioPieceId(sp.id)}
                                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete Studio Piece"
                                  aria-label="Delete Studio Piece"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          <StudioPieceFormModal
            isOpen={isStudioModalOpen}
            onClose={() => {
              setIsStudioModalOpen(false);
              setEditingStudioPiece(null);
            }}
            piece={editingStudioPiece}
            onSave={async (payload) => {
              const saved = await customStudioService.savePiece(payload);
              setStudioPieces((prev) => {
                const exists = prev.some((x) => x.id === saved.id);
                return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
              });
              addToast(`Studio piece "${saved.title}" saved (${saved.status})`);
            }}
          />

          <ConfirmationDialog
            isOpen={!!deletingStudioPieceId}
            onClose={() => setDeletingStudioPieceId(null)}
            onConfirm={async () => {
              if (!deletingStudioPieceId) return;
              try {
                await customStudioService.deletePiece(deletingStudioPieceId);
                setStudioPieces((prev) => prev.filter((x) => x.id !== deletingStudioPieceId));
                addToast('Studio piece removed', 'info');
              } catch (err: any) {
                addToast(err?.message || 'Failed to delete studio piece', 'error');
              } finally {
                setDeletingStudioPieceId(null);
              }
            }}
            title="Delete Studio Piece"
            message="Are you sure you want to remove this piece from Custom Studio? Existing customer requests preserve their snapshot."
            confirmLabel="Yes, Delete Piece"
            confirmVariant="danger"
          />
        </div>
      ) : (
      <>
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex-1 flex flex-col sm:flex-row items-center gap-3 max-w-xl">
          {/* Search Input */}
          <div className="relative w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by title, SKU, resin ratio..."
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
            />
          </div>

          {/* Category Dropdown */}
          <div className="relative w-full sm:w-48 shrink-0">
            <Filter className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3.5" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
            >
              <option value="all">All Categories</option>
              <option value="keepsakes">Bridal Keepsakes</option>
              <option value="casting">3:1 Casting Resin</option>
              <option value="deep_pour">2:1 Deep Pour River</option>
              <option value="pigments">Mica Pigments</option>
              <option value="molds">Silicone Molds</option>
              <option value="accessories">Craft Tools & Accessories</option>
            </select>
          </div>
        </div>

        {/* Deduplicated: Only show top action when catalog is not empty */}
        {products.length > 0 && (
          <button
            onClick={onOpenNewProduct}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-xl bg-[#cda851] text-[#1c1b18] text-xs font-bold hover:bg-[#dfc27d] transition-colors shadow-sm shrink-0 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        )}
      </div>

      {/* Loading Skeletons during initial database sync */}
      {isLoadingDb && products.length === 0 && (
        <div className="space-y-4">
          <div className="md:hidden">
            <MobileCardSkeleton count={3} />
          </div>
          <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden p-2">
            <TableSkeleton rows={5} columns={7} />
          </div>
        </div>
      )}

      {/* Zero Mock Data Empty Catalog State */}
      {!isLoadingDb && products.length === 0 && !search && selectedCategory === 'all' && (
        <div className="my-6">
          <EmptyState
            icon={Sparkles}
            title="No Products Yet"
            description="Zero mock data active. Only real products created in this portal or imported into your Supabase database will appear here and on the live storefront."
            action={{
              label: 'Add First Product',
              onClick: onOpenNewProduct,
              icon: Plus
            }}
            secondaryAction={{
              label: isLoadingDb ? 'Checking DB...' : 'Sync from Supabase',
              onClick: refreshFromDb,
              icon: RefreshCw,
              loading: isLoadingDb
            }}
          />
        </div>
      )}

      {/* Empty Filter State (Mobile & Desktop) */}
      {products.length > 0 && filteredProducts.length === 0 && (
        <div className="py-4">
          <EmptyState
            icon={Search}
            title="No Matching Products"
            description="No products match your current search query or category filter. Try clearing filters or searching for another keyword."
            compact
            secondaryAction={{
              label: 'Clear Filters',
              onClick: () => {
                setSearch('');
                setSelectedCategory('all');
              }
            }}
          />
        </div>
      )}

      {/* Mobile Card List (Visible on Phone Screens < 768px) */}
      {filteredProducts.length > 0 && (
        <div className="md:hidden space-y-3">
          {filteredProducts.map((p) => (
          <div
            key={p.id}
            className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-sm space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#e6e2d8] shrink-0 bg-gray-50">
                <img
                  src={p.image}
                  alt={p.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-1">
                  <h4 className="font-bold text-sm text-[#1c1b18] leading-tight line-clamp-2">
                    {p.name}
                  </h4>
                  {p.badge && (
                    <span className="shrink-0 text-[9px] font-bold text-[#9e3322] bg-[#9e3322]/10 px-1.5 py-0.5 rounded">
                      {p.badge}
                    </span>
                  )}
                </div>
                {p.subtitle && (
                  <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">{p.subtitle}</p>
                )}
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                    {p.sku}
                  </span>
                  <span className="text-[10px] font-semibold text-gray-600 capitalize">
                    {p.category.replace('_', ' ')}
                  </span>
                  {p.ratio && (
                    <span className="px-1.5 py-0.5 rounded bg-[#23211d] text-[#cda851] text-[9px] font-bold font-mono">
                      {p.ratio}
                    </span>
                  )}
                  {p.gender === 'women' && (
                    <span className="px-1.5 py-0.5 rounded bg-[#9e3322]/10 text-[#9e3322] text-[9px] font-semibold">
                      🌸 Women
                    </span>
                  )}
                  {p.gender === 'men' && (
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 text-[9px] font-semibold">
                      👔 Men
                    </span>
                  )}
                  {((p.colors && p.colors.length > 0) || (p.shapes && p.shapes.length > 0) || (p.sizes && p.sizes.length > 0)) && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[9px] font-semibold">
                      🎨 Varieties
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Price & Stock Stats */}
            <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
              <div>
                <span className="font-bold text-base text-[#1c1b18]">₹{p.price.toLocaleString()}</span>
                {p.regularPrice > p.price && (
                  <span className="text-[10px] text-gray-400 line-through ml-1.5">
                    ₹{p.regularPrice.toLocaleString()}
                  </span>
                )}
              </div>
              <div className="text-right">
                <span
                  className={`font-semibold text-xs ${
                    p.stockQuantity === 0
                      ? 'text-red-600'
                      : p.stockQuantity <= (p.lowStockThreshold || 5)
                      ? 'text-amber-600'
                      : 'text-gray-700'
                  }`}
                >
                  {p.stockQuantity} units
                </span>
              </div>
            </div>

            {/* Bottom Actions Row: One-tap Stock Toggle & Action Icons */}
            <div className="flex items-center justify-between pt-2 border-t border-gray-100 gap-2">
              <button
                onClick={() => toggleStock(p.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition-all ${
                  p.inStock
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {p.inStock ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>In Stock</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-red-600" />
                    <span>Out of Stock</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => duplicateProduct(p.id)}
                  className="p-2 text-gray-500 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
                  title="Duplicate Product"
                  aria-label="Duplicate Product"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setEditingProduct(p)}
                  className="p-2 text-gray-700 hover:text-[#cda851] bg-gray-50 hover:bg-[#cda851]/10 rounded-xl transition-colors"
                  title="Edit Product"
                  aria-label="Edit Product"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDeletingProductId(p.id)}
                  className="p-2 text-gray-400 hover:text-red-600 bg-gray-50 hover:bg-red-50 rounded-xl transition-colors"
                  title="Delete Product"
                  aria-label="Delete Product"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Desktop Products Table Card (Hidden on Mobile) */}
      {filteredProducts.length > 0 && (
        <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#faf8f5] border-b border-[#e6e2d8] text-gray-400 font-bold uppercase text-[10px]">
                  <th className="py-3 px-4 text-left">Product</th>
                  <th className="py-3 px-3 text-left">Category &amp; SKU</th>
                  <th className="py-3 px-3 text-right">Selling Price</th>
                  <th className="py-3 px-3 text-center">Ratio / Specs</th>
                  <th className="py-3 px-3 text-center">Stock Count</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="interactive-row group">
                    {/* Title & Image */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#e6e2d8] shrink-0 bg-gray-50">
                          <img
                            src={p.image}
                            alt={p.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300 ease-out"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#1c1b18] truncate max-w-xs">{p.name}</div>
                          {p.subtitle && (
                            <div className="text-[11px] text-gray-500 truncate max-w-xs mt-0.5">
                              {p.subtitle}
                            </div>
                          )}
                          {p.badge && (
                            <span className="inline-block mt-1 text-[9px] font-bold text-[#9e3322] bg-[#9e3322]/10 px-1.5 py-0.5 rounded">
                              {p.badge}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Category & SKU */}
                    <td className="py-3 px-3">
                      <span className="font-semibold text-gray-800 capitalize">
                        {p.category.replace('_', ' ')}
                      </span>
                      <div className="text-[10px] text-gray-400 font-mono mt-0.5">{p.sku}</div>
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {p.gender === 'women' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#9e3322]/10 text-[#9e3322] text-[9px] font-semibold">
                            🌸 Women
                          </span>
                        )}
                        {p.gender === 'men' && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 text-[9px] font-semibold">
                            👔 Men
                          </span>
                        )}
                        {((p.colors && p.colors.length > 0) || (p.shapes && p.shapes.length > 0) || (p.sizes && p.sizes.length > 0)) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[9px] font-semibold">
                            🎨 Varieties
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Price */}
                    <td className="py-3 px-3 text-right">
                      <div className="font-bold text-[#1c1b18]">₹{p.price.toLocaleString()}</div>
                      {p.regularPrice > p.price && (
                        <div className="text-[10px] text-gray-400 line-through">
                          ₹{p.regularPrice.toLocaleString()}
                        </div>
                      )}
                    </td>

                    {/* Ratio / Specs */}
                    <td className="py-3 px-3 text-center">
                      {p.ratio ? (
                        <span className="px-2 py-0.5 rounded-md bg-[#23211d] text-[#cda851] text-[10px] font-bold font-mono">
                          {p.ratio}
                        </span>
                      ) : (
                        <span className="text-gray-400 text-[11px]">—</span>
                      )}
                    </td>

                    {/* Stock Count */}
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`font-semibold ${
                          p.stockQuantity === 0
                            ? 'text-red-600'
                            : p.stockQuantity <= (p.lowStockThreshold || 5)
                            ? 'text-amber-600'
                            : 'text-gray-800'
                        }`}
                      >
                        {p.stockQuantity} units
                      </span>
                    </td>

                    {/* Stock Toggle Button */}
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() => toggleStock(p.id)}
                        title="Click to toggle stock status"
                        className={`interactive-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer active:scale-95 ${
                          p.inStock
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200'
                            : 'bg-red-100 text-red-800 border border-red-200 hover:bg-red-200'
                        }`}
                      >
                        {p.inStock ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>In Stock</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-red-600" />
                            <span>Out of Stock</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => duplicateProduct(p.id)}
                          className="interactive-btn p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all cursor-pointer active:scale-90"
                          title="Duplicate Product"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingProduct(p)}
                          className="interactive-btn p-1.5 text-gray-400 hover:text-[#cda851] hover:bg-amber-50 rounded-lg transition-all cursor-pointer active:scale-90"
                          title="Edit Product"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeletingProductId(p.id)}
                          className="interactive-btn p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer active:scale-90"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {(isCreateModalOpen || editingProduct) && (
        <ProductFormModal
          isOpen={isCreateModalOpen || !!editingProduct}
          onClose={() => {
            setIsCreateModalOpen(false);
            setEditingProduct(null);
          }}
          product={editingProduct}
          onSubmit={(data) => {
            if (editingProduct) {
              updateProduct(editingProduct.id, data);
            } else {
              addProduct(data);
            }
          }}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmationDialog
        isOpen={!!deletingProductId}
        onClose={() => setDeletingProductId(null)}
        onConfirm={() => {
          if (deletingProductId) {
            deleteProduct(deletingProductId);
            setDeletingProductId(null);
          }
        }}
        title="Delete Product"
        message="Are you sure you want to delete this product? This will remove it from the catalog and the live storefront."
        confirmLabel="Yes, Delete Product"
        confirmVariant="danger"
      />
      </>
      )}
    </div>
  );
};
