import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus, StudioRequest } from '../types';
import { customStudioService } from '../services/customStudioService';
import { StatusBadge } from '../components/common/Badge';
import { OrderDetailDrawer } from '../components/orders/OrderDetailDrawer';
import { InvoiceModal } from '../components/orders/InvoiceModal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton, MobileCardSkeleton } from '../components/common/Skeleton';
import { Search, Filter, FileText, Truck, Eye, Package, RefreshCw, Clock, Trash2, Copy, Sparkles } from 'lucide-react';

const formatOrderTimestamp = (dateStr: string) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr || 'Just now';
  const dateFormatted = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timeFormatted = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return `${dateFormatted}, ${timeFormatted}`;
};

interface OrdersProps {
  selectedOrder: Order | null;
  setSelectedOrder: (order: Order | null) => void;
}

export const Orders: React.FC<OrdersProps> = ({ selectedOrder, setSelectedOrder }) => {
  const {
    orders,
    updateOrderStatus,
    updateOrderTracking,
    cancelOrder,
    refundOrder,
    deleteOrder,
    clearAllOrders,
    refreshFromDb,
    isLoadingDb,
    addToast
  } = useStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [customSubTab, setCustomSubTab] = useState<'new_requests' | 'booked'>('new_requests');
  const [studioRequests, setStudioRequests] = useState<StudioRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<StudioRequest | null>(null);
  const [quotePriceInput, setQuotePriceInput] = useState<string>('');
  const [quoteNoteInput, setQuoteNoteInput] = useState<string>('');
  const [savingQuote, setSavingQuote] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

  const loadStudioRequests = useCallback(async () => {
    setRequestsLoading(true);
    try {
      const list = await customStudioService.listRequests();
      setStudioRequests(list);
    } catch (err: any) {
      console.warn('[Orders] Studio requests load notice:', err?.message);
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudioRequests();
  }, [loadStudioRequests]);

  const filteredRequests = studioRequests.filter((r) => {
    const q = search.toLowerCase();
    return (
      !q ||
      r.requestNumber.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.phone.includes(q) ||
      r.customerEmail.toLowerCase().includes(q) ||
      (r.pieceSnapshot?.title || '').toLowerCase().includes(q) ||
      (r.notes || '').toLowerCase().includes(q)
    );
  });

  const statuses: { label: string; value: string }[] = [
    { label: 'All Active Orders', value: 'all' },
    { label: '🌸 Custom Floral Preservation', value: 'custom_preservation' },
    { label: 'Processing / Garland Pickup', value: 'processing' },
    { label: 'Shipped (In Transit)', value: 'shipped' },
    { label: 'Delivered', value: 'delivered' },
    { label: 'Failed / Pending Payments', value: 'unpaid_payments' },
    { label: 'Cancelled / Refunded', value: 'cancelled' }
  ];

  const isUnpaidOrder = (o: Order) =>
    o.orderStatus === 'pending_payment' ||
    o.orderStatus === 'payment_failed' ||
    o.paymentStatus === 'failed' ||
    (o.paymentStatus === 'pending' && o.orderStatus === 'pending');

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      o.customerName.toLowerCase().includes(search.toLowerCase()) ||
      (o.customerEmail && o.customerEmail.toLowerCase().includes(search.toLowerCase())) ||
      (o.customerPhone && o.customerPhone.includes(search)) ||
      (o.trackingNumber && o.trackingNumber.toLowerCase().includes(search.toLowerCase())) ||
      o.shippingAddress.pincode.includes(search) ||
      o.shippingAddress.city.toLowerCase().includes(search.toLowerCase()) ||
      (o.customDetails?.engraving && o.customDetails.engraving.toLowerCase().includes(search.toLowerCase()));

    const isCustomOrder = Boolean(
      o.isCustomPreservation ||
      o.customDetails ||
      (o.items && o.items.some((i) => i.sku === 'RAM-CUSTOM-KEEP' || (i as any).isCustomPreservation || (i as any).customDetails))
    );

    const unpaid = isUnpaidOrder(o);

    const matchesStatus =
      statusFilter === 'unpaid_payments'
        ? unpaid
        : statusFilter === 'all'
        ? !unpaid
        : statusFilter === 'custom_preservation'
        ? isCustomOrder && !unpaid
        : statusFilter === 'cancelled'
        ? o.orderStatus === 'cancelled' || o.orderStatus === 'refunded'
        : o.orderStatus === statusFilter && !unpaid;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Filter and Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, Order #, Customer, AWB, or PIN..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#e6e2d8] bg-white text-xs focus:ring-2 focus:ring-[#cda851] outline-none"
          />
        </div>

        {/* Filter Pills & Purge Action */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {statuses.map((s) => (
            <button
              key={s.value}
              onClick={() => setStatusFilter(s.value)}
              className={`interactive-btn px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                statusFilter === s.value
                  ? 'bg-[#1c1b18] text-[#cda851] shadow-sm'
                  : 'bg-white text-gray-600 border border-[#e6e2d8] hover:bg-gray-50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-navigation inside Custom Floral Preservation Tab: New Requests (Enquiries before quoting) vs Booked Orders */}
      {statusFilter === 'custom_preservation' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#e6e2d8] rounded-2xl p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomSubTab('new_requests')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                customSubTab === 'new_requests'
                  ? 'bg-[#1c1b18] text-[#cda851] shadow-2xs'
                  : 'bg-[#faf8f5] text-gray-700 border border-[#e6e2d8] hover:bg-gray-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>New Requests ({studioRequests.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomSubTab('booked')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                customSubTab === 'booked'
                  ? 'bg-[#1c1b18] text-[#cda851] shadow-2xs'
                  : 'bg-[#faf8f5] text-gray-700 border border-[#e6e2d8] hover:bg-gray-50'
              }`}
            >
              Booked Orders ({filteredOrders.length})
            </button>
          </div>
          {customSubTab === 'new_requests' && (
            <button
              type="button"
              onClick={loadStudioRequests}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#e6e2d8] bg-[#faf8f5] text-xs font-semibold text-gray-700 hover:bg-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${requestsLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Enquiries</span>
            </button>
          )}
        </div>
      )}

      {statusFilter === 'custom_preservation' && customSubTab === 'new_requests' ? (
        <div className="space-y-4">
          {requestsLoading && studioRequests.length === 0 ? (
            <MobileCardSkeleton count={2} />
          ) : filteredRequests.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No Studio Enquiries Yet"
              description="Custom Studio piece requests and general enquiries submitted by customers will appear here for review before quoting."
              secondaryAction={{
                label: 'Refresh Enquiries',
                onClick: loadStudioRequests,
                icon: RefreshCw,
                loading: requestsLoading
              }}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredRequests.map((req) => (
                <div key={req.id} className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-2xs flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {req.pieceSnapshot?.photo ? (
                        <img src={req.pieceSnapshot.photo} alt={req.pieceSnapshot.title || 'Studio piece'} className="w-12 h-12 rounded-xl object-cover border border-[#e6e2d8] shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] flex items-center justify-center text-[#cda851] shrink-0">
                          <Sparkles className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#1c1b18]">{req.requestNumber}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#fdf6f3] text-[#9e3322] border border-[#9e3322]/20">
                            {req.requestType === 'general' ? 'General Enquiry' : 'Piece Request'}
                          </span>
                        </div>
                        <h3 className="font-serif font-bold text-sm text-[#1c1b18] truncate mt-0.5">
                          {req.pieceSnapshot?.title || 'General Custom Studio Enquiry'}
                        </h3>
                        {req.pieceSnapshot?.category && (
                          <p className="text-[11px] text-gray-500">{req.pieceSnapshot.category}</p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        req.status === 'new'
                          ? 'bg-amber-100 text-amber-800'
                          : req.status === 'quoted'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] text-xs space-y-1">
                    <p className="font-bold text-[#1c1b18]">
                      {req.customerName} • <span className="font-mono font-normal">{req.phone}</span>
                    </p>
                    {req.customerEmail && <p className="text-[11px] text-gray-600">{req.customerEmail}</p>}
                    {req.shippingAddress && (
                      <p className="text-[11px] text-gray-700">
                        {req.shippingAddress}{req.pincode ? ` - ${req.pincode}` : ''}
                      </p>
                    )}
                    {(Number(req.quotedPrice || 0) > 0 || Number(req.pieceSnapshot?.basePrice || 0) > 0) && (
                      <p className="text-[11px] font-bold text-[#9e3322]">
                        {Number(req.quotedPrice || 0) > 0
                          ? `Quoted Price: ₹${Number(req.quotedPrice).toLocaleString('en-IN')}`
                          : `Base Piece Price: ₹${Number(req.pieceSnapshot?.basePrice).toLocaleString('en-IN')}`}
                        {req.orderNumber ? ` • Booked Order #${req.orderNumber}` : ''}
                      </p>
                    )}
                  </div>

                  {Array.isArray(req.referencePhotos) && req.referencePhotos.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {req.referencePhotos.map((u, idx) => (
                        <a key={idx} href={u} target="_blank" rel="noreferrer" className="w-12 h-12 rounded-lg overflow-hidden border border-[#e6e2d8] shrink-0">
                          <img src={u} alt={`Ref ${idx + 1}`} className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}

                  {Object.keys(req.configuredValues || {}).length > 0 && (
                    <div className="space-y-1 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Submitted Specifications</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {Object.entries(req.configuredValues).map(([k, v]) => (
                          <div key={k} className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e6e2d8]">
                            <span className="block text-[10px] text-gray-500">{k}</span>
                            <span className="font-semibold text-[#1c1b18] break-words">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {req.notes && (
                    <div className="text-xs text-gray-700 bg-white border border-[#e6e2d8] rounded-xl p-2.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Notes</span>
                      <p className="whitespace-pre-wrap">{req.notes}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f0ece3]">
                    <span className="text-[11px] text-gray-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatOrderTimestamp(req.createdAt)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRequest(req);
                          const initPrice = req.quotedPrice ?? req.pieceSnapshot?.basePrice ?? '';
                          setQuotePriceInput(initPrice ? String(initPrice) : '');
                          setQuoteNoteInput(req.quoteNote || '');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[#e6e2d8] text-[11px] font-bold text-[#1c1b18] hover:bg-gray-50 cursor-pointer"
                      >
                        {Number(req.quotedPrice || 0) > 0 ? 'Edit Quote' : 'Review & Quote'}
                      </button>
                      {req.status === 'new' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const upd = await customStudioService.updateRequestStatus(req.id, 'reviewed');
                              setStudioRequests((prev) => prev.map((x) => (x.id === req.id ? { ...x, status: upd.status || 'reviewed' } : x)));
                              addToast(`Enquiry ${req.requestNumber} marked reviewed`);
                            } catch (err: any) {
                              addToast(err?.message || 'Update failed', 'error');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#1c1b18] text-[#cda851] text-[11px] font-bold cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                      )}
                      {req.status !== 'quoted' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const upd = await customStudioService.updateRequestStatus(req.id, 'quoted');
                              setStudioRequests((prev) => prev.map((x) => (x.id === req.id ? { ...x, status: upd.status || 'quoted' } : x)));
                              addToast(`Enquiry ${req.requestNumber} marked quoted`);
                            } catch (err: any) {
                              addToast(err?.message || 'Update failed', 'error');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Quoted
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Loading Skeletons during live database sync */}
      {isLoadingDb && orders.length === 0 && (
        <div className="space-y-4">
          <div className="md:hidden">
            <MobileCardSkeleton count={3} />
          </div>
          <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden p-2">
            <TableSkeleton rows={5} columns={7} />
          </div>
        </div>
      )}

      {/* Zero Orders in Store State */}
      {!isLoadingDb && orders.length === 0 && (
        <div className="my-6">
          <EmptyState
            icon={Package}
            title="No Customer Orders Yet"
            description="Real-time orders placed on the live storefront via Razorpay or COD will automatically appear here for verification and dispatch."
            secondaryAction={{
              label: isLoadingDb ? 'Checking DB...' : 'Sync Orders from Supabase',
              onClick: refreshFromDb,
              icon: RefreshCw,
              loading: isLoadingDb
            }}
          />
        </div>
      )}

      {/* Empty Filter State (Mobile & Desktop) */}
      {orders.length > 0 && filteredOrders.length === 0 && (
        <div className="py-4">
          <EmptyState
            icon={Search}
            title="No Matching Orders"
            description="No orders match your filter criteria. Try adjusting your search term or switching to 'All Orders'."
            compact
            secondaryAction={{
              label: 'Reset Filters',
              onClick: () => {
                setSearch('');
                setStatusFilter('all');
              }
            }}
          />
        </div>
      )}

      {/* Mobile Orders Card List (Visible on Phone Screens < 768px) */}
      {filteredOrders.length > 0 && (
        <div className="md:hidden space-y-3">
          {filteredOrders.map((ord) => (
          <div
            key={ord.id}
            className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-sm space-y-3"
          >
            {/* Header: Order #, Order ID, Date, Status */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-sm text-[#1c1b18] whitespace-nowrap">
                    {ord.orderNumber}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigator.clipboard.writeText(ord.orderNumber);
                      addToast(`Copied Order #${ord.orderNumber}`, 'success');
                    }}
                    className="p-1 text-gray-400 hover:text-[#cda851] rounded hover:bg-gray-100 transition-colors cursor-pointer"
                    title="Copy Order Number"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
                {ord.id && ord.id !== ord.orderNumber && (
                  <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10.5px]">
                    <span className="text-[9.5px] uppercase font-bold text-gray-400 shrink-0">Order ID:</span>
                    <span
                      className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-700 border border-gray-200 font-semibold cursor-pointer select-all flex items-center gap-1 hover:bg-amber-50 hover:text-amber-900 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(ord.id);
                        addToast(`Copied Order ID: ${ord.id}`, 'success');
                      }}
                      title="Click to copy Order ID"
                    >
                      <span className="truncate max-w-[180px]">{ord.id}</span>
                      <Copy className="w-2.5 h-2.5 text-[#cda851]" />
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1 text-[10.5px] text-gray-500 font-medium mt-1">
                  <Clock className="w-3 h-3 text-[#cda851] shrink-0" />
                  <span>{formatOrderTimestamp(ord.createdAt)}</span>
                </div>
                {Boolean(ord.isCustomPreservation || ord.customDetails) && (
                  <div className="mt-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold">
                      <span>🌸 Preservation:</span>
                      <span className="text-gray-600 font-semibold">{ord.preservationStage || 'Awaiting Pickup'}</span>
                    </span>
                  </div>
                )}
              </div>
              <StatusBadge status={ord.orderStatus} />
            </div>

            {/* Customer & Location */}
            <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-gray-900">{ord.customerName}</div>
                <div className="text-[11px] text-gray-500">
                  {ord.shippingAddress.city}, {ord.shippingAddress.state} ({ord.shippingAddress.pincode})
                </div>
              </div>
              <div className="text-right">
                <div className="font-serif font-bold text-base text-[#1c1b18]">
                  ₹{ord.totalAmount.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-700 font-medium">
                  {ord.paymentMethod.toUpperCase()} • Paid
                </div>
              </div>
            </div>

            {/* Items summary */}
            <div className="p-2.5 rounded-xl bg-[#faf8f5] text-xs space-y-1">
              <div className="text-[10px] uppercase font-bold text-gray-400">Items:</div>
              {ord.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between text-gray-700">
                  <span className="truncate max-w-[200px]">
                    {it.quantity}x {it.productName || (it as any).name || 'Product'}
                  </span>
                  <span className="font-mono text-[11px]">₹{it.totalPrice.toLocaleString()}</span>
                </div>
              ))}
            </div>

            {/* Courier Tracking Info if present */}
            {ord.trackingNumber ? (
              <div className="flex items-center gap-2 p-2 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
                <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="font-medium text-[11px]">
                  {ord.carrier || 'Delhivery'}:{' '}
                  <span className="font-mono font-bold">{ord.trackingNumber}</span>
                </span>
              </div>
            ) : (
              <div className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1.5">
                <span>Awaiting Courier AWB Assignment</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => setSelectedOrder(ord)}
                className="flex-1 py-2 px-3 rounded-xl bg-[#1c1b18] text-[#cda851] text-xs font-bold hover:bg-[#2c2924] transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Details &amp; Shipping</span>
              </button>
              <button
                onClick={() => setInvoiceOrder(ord)}
                className="py-2 px-3 rounded-xl border border-[#e6e2d8] text-gray-700 hover:bg-gray-50 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                title="View Invoice"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Invoice</span>
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Delete order #${ord.orderNumber}?`)) {
                    deleteOrder(ord.id);
                  }
                }}
                className="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition-colors flex items-center justify-center cursor-pointer"
                title="Delete Order"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Desktop Orders Table (Hidden on Mobile) */}
      {filteredOrders.length > 0 && (
        <div className="hidden md:block bg-white border border-[#e6e2d8] rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#faf8f5] border-b border-[#e6e2d8] text-gray-400 font-bold uppercase text-[10px]">
                  <th className="py-3 px-4 text-left">Order &amp; Date</th>
                  <th className="py-3 px-3 text-left">Customer &amp; Location</th>
                  <th className="py-3 px-3 text-left">Preserved Keepsakes / Kits</th>
                  <th className="py-3 px-3 text-right">Total (₹)</th>
                  <th className="py-3 px-3 text-left">Courier Tracking</th>
                  <th className="py-3 px-3 text-center">Fulfillment</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => setSelectedOrder(ord)}
                    className="interactive-row cursor-pointer group"
                  >
                    {/* Order Number, Order ID & Timestamp */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-sm text-[#1c1b18] whitespace-nowrap">
                          {ord.orderNumber}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(ord.orderNumber);
                            addToast(`Copied Order #${ord.orderNumber}`, 'success');
                          }}
                          className="p-1 text-gray-400 hover:text-[#cda851] rounded hover:bg-gray-100 transition-colors cursor-pointer"
                          title="Copy Order Number"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                      {ord.id && ord.id !== ord.orderNumber && (
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10.5px]">
                          <span className="text-[9.5px] uppercase font-bold text-gray-400 shrink-0">Order ID:</span>
                          <span
                            className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-700 border border-gray-200 font-semibold cursor-pointer select-all flex items-center gap-1 hover:bg-amber-50 hover:text-amber-900 transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard.writeText(ord.id);
                              addToast(`Copied Order ID: ${ord.id}`, 'success');
                            }}
                            title="Click to copy Order ID"
                          >
                            <span className="truncate max-w-[170px]">{ord.id}</span>
                            <Copy className="w-2.5 h-2.5 text-[#cda851]" />
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium mt-1 whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5 text-[#cda851] shrink-0" />
                        <span>{formatOrderTimestamp(ord.createdAt)}</span>
                      </div>
                      {Boolean(ord.isCustomPreservation || ord.customDetails) && (
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold">
                            <span>🌸 Preservation:</span>
                            <span className="text-gray-600 font-semibold">{ord.preservationStage || 'Awaiting Pickup'}</span>
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Customer & Location */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-gray-800">{ord.customerName}</div>
                      <div className="text-[11px] text-gray-500 font-mono">
                        {ord.shippingAddress.city} • PIN: {ord.shippingAddress.pincode}
                      </div>
                    </td>

                    {/* Items */}
                    <td className="py-3.5 px-3 max-w-xs">
                      <div className="truncate font-medium text-gray-700">
                        {ord.items.map((i) => `${i.quantity}x ${i.productName || (i as any).name || 'Product'}`).join(', ')}
                      </div>
                      {ord.items.some((i) => i.customNote) && (
                        <span className="inline-block mt-0.5 text-[9px] font-bold text-amber-800 bg-amber-50 px-1 rounded border border-amber-200">
                          Custom Note Attached
                        </span>
                      )}
                    </td>

                    {/* Total Amount */}
                    <td className="py-3.5 px-3 text-right">
                      <div className="font-bold text-sm text-[#1c1b18]">
                        ₹{ord.totalAmount.toLocaleString()}
                      </div>
                      <div className={`text-[10px] font-semibold uppercase ${
                        ord.paymentStatus === 'paid'
                          ? 'text-emerald-700'
                          : ord.paymentStatus === 'failed'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}>
                        {ord.paymentMethod} • {ord.paymentStatus}
                      </div>
                    </td>

                    {/* Tracking */}
                    <td className="py-3.5 px-3">
                      {ord.trackingNumber ? (
                        <div className="flex items-center gap-1.5 text-teal-800 font-mono font-medium text-[11px]">
                          <Truck className="w-3.5 h-3.5 text-teal-600" />
                          <span>
                            {ord.carrier}: {ord.trackingNumber}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400 italic text-[11px]">Unassigned</span>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-3 text-center">
                      <StatusBadge status={ord.orderStatus} />
                    </td>

                    {/* Actions - Canonical Entry Point */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrder(ord);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c1b18] text-[#cda851] text-xs font-bold hover:bg-[#2d2a24] transition-colors cursor-pointer shadow-sm active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Manage</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Delete order #${ord.orderNumber}?`)) {
                              deleteOrder(ord.id);
                            }
                          }}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors cursor-pointer"
                          title="Delete Order"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Slide-Over Order Detail Drawer */}
      {selectedOrder && (
        <OrderDetailDrawer
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={(id, st, note) => {
            updateOrderStatus(id, st, note);
            const fresh = orders.find((o) => o.id === id);
            if (fresh) setSelectedOrder(fresh);
          }}
          onUpdateTracking={(id, carrier, awb) => {
            updateOrderTracking(id, carrier, awb);
            const fresh = orders.find((o) => o.id === id);
            if (fresh) setSelectedOrder(fresh);
          }}
          onCancelOrder={(id) => setCancellingOrderId(id)}
          onRefundOrder={(id) => {
            refundOrder(id);
            const fresh = orders.find((o) => o.id === id);
            if (fresh) setSelectedOrder(fresh);
          }}
          onDeleteOrder={(id) => {
            deleteOrder(id);
            setSelectedOrder(null);
          }}
          onOpenInvoice={(ord) => setInvoiceOrder(ord)}
        />
      )}

      {/* Invoice Modal */}
      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          isOpen={!!invoiceOrder}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {/* Cancel Order Confirmation */}
      <ConfirmationDialog
        isOpen={!!cancellingOrderId}
        onClose={() => setCancellingOrderId(null)}
        onConfirm={() => {
          if (cancellingOrderId) {
            cancelOrder(cancellingOrderId);
            setCancellingOrderId(null);
            setSelectedOrder(null);
          }
        }}
        title="Cancel Customer Order"
        message="Are you sure you want to cancel this order? This updates fulfillment status and notifies express couriers."
        confirmLabel="Cancel Order"
        confirmVariant="danger"
      />
      </>
      )}

      {/* Enquiry Review Detail & Quote Pricing Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl border border-[#e6e2d8] max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#e6e2d8] pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-[#9e3322]">{selectedRequest.requestNumber}</span>
                <h3 className="font-serif text-lg font-bold text-[#1c1b18]">
                  {selectedRequest.pieceSnapshot?.title || 'General Custom Studio Enquiry'}
                </h3>
                <p className="text-xs text-gray-500">Review details &amp; set or adjust custom quote price</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="px-2.5 py-1 rounded-lg bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p><strong>Customer:</strong> {selectedRequest.customerName}</p>
              <p><strong>Phone:</strong> {selectedRequest.phone}</p>
              {selectedRequest.customerEmail && <p><strong>Email:</strong> {selectedRequest.customerEmail}</p>}
              {selectedRequest.shippingAddress && (
                <p><strong>Address:</strong> {selectedRequest.shippingAddress}{selectedRequest.pincode ? ` - ${selectedRequest.pincode}` : ''}</p>
              )}
              <p><strong>Category:</strong> {selectedRequest.pieceSnapshot?.category || 'General'}</p>
              {Object.entries(selectedRequest.configuredValues || {}).map(([k, v]) => (
                <p key={k}><strong>{k}:</strong> {v}</p>
              ))}
              {selectedRequest.notes && (
                <div className="p-3 rounded-xl bg-[#faf8f5] border border-[#e6e2d8]">
                  <strong>Notes:</strong>
                  <p className="mt-1 whitespace-pre-wrap">{selectedRequest.notes}</p>
                </div>
              )}
              {Array.isArray(selectedRequest.referencePhotos) && selectedRequest.referencePhotos.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {selectedRequest.referencePhotos.map((u, idx) => (
                    <a key={idx} href={u} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-lg overflow-hidden border border-[#e6e2d8]">
                      <img src={u} alt={`Ref ${idx + 1}`} className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {selectedRequest.status !== 'booked' && (
              <div className="p-3.5 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] space-y-2.5">
                <p className="text-xs font-bold text-[#1c1b18]">Set / Edit Quote Price (Customer Checkout)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">Quote Price (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={quotePriceInput}
                      onChange={(e) => setQuotePriceInput(e.target.value)}
                      placeholder="e.g. 2499"
                      className="w-full h-9 px-3 rounded-lg border border-[#e6e2d8] bg-white text-xs font-mono outline-none focus:ring-2 focus:ring-[#cda851]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">Quote Note (optional)</label>
                    <input
                      type="text"
                      value={quoteNoteInput}
                      onChange={(e) => setQuoteNoteInput(e.target.value)}
                      placeholder="e.g. Includes 12x16 frame & cure"
                      className="w-full h-9 px-3 rounded-lg border border-[#e6e2d8] bg-white text-xs outline-none focus:ring-2 focus:ring-[#cda851]"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingQuote}
                  onClick={async () => {
                    const priceVal = Math.max(0, Number(quotePriceInput) || 0);
                    if (priceVal <= 0) {
                      addToast('Enter a valid quote price (> ₹0)', 'error');
                      return;
                    }
                    setSavingQuote(true);
                    try {
                      const upd = await customStudioService.updateRequestStatus(selectedRequest.id, {
                        status: 'quoted',
                        quotedPrice: priceVal,
                        quoteNote: quoteNoteInput.trim()
                      });
                      setStudioRequests((prev) => prev.map((x) => (x.id === selectedRequest.id ? upd : x)));
                      setSelectedRequest(upd);
                      addToast(`Quote ₹${priceVal.toLocaleString('en-IN')} saved for ${selectedRequest.requestNumber}`);
                    } catch (err: any) {
                      addToast(err?.message || 'Failed to save quote', 'error');
                    } finally {
                      setSavingQuote(false);
                    }
                  }}
                  className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingQuote ? 'Saving Quote...' : 'Save Quote Price & Mark Quoted'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
