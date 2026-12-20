import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus, PersonalizationEntry } from '../types';
import { StatusBadge } from '../components/common/Badge';
import { OrderDetailDrawer } from '../components/orders/OrderDetailDrawer';
import { PersonalizationPhotoThumb } from '../components/orders/PersonalizationPhotoThumb';
import { InvoiceModal } from '../components/orders/InvoiceModal';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { EmptyState } from '../components/common/EmptyState';
import { TableSkeleton, MobileCardSkeleton } from '../components/common/Skeleton';
import { Search, Filter, FileText, Truck, Eye, Package, RefreshCw, Clock, Trash2, Copy, Sparkles, Camera, Download, X } from 'lucide-react';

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
  const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string; title: string } | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

  const statuses: { label: string; value: string }[] = [
    { label: 'All Active Orders', value: 'all' },
    { label: 'Custom Order', value: 'custom_preservation' },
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
    const q = search.toLowerCase();
    const matchesPersonalization =
      Array.isArray(o.items) &&
      o.items.some((i) =>
        (i.productName && i.productName.toLowerCase().includes(q)) ||
        (Array.isArray(i.personalization) &&
          i.personalization.some(
            (p) =>
              (p.label && p.label.toLowerCase().includes(q)) ||
              (p.value && p.value.toLowerCase().includes(q))
          ))
      );

    const matchesSearch =
      !q ||
      o.id.toLowerCase().includes(q) ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.customerEmail && o.customerEmail.toLowerCase().includes(q)) ||
      (o.customerPhone && o.customerPhone.includes(search)) ||
      (o.trackingNumber && o.trackingNumber.toLowerCase().includes(q)) ||
      o.shippingAddress.pincode.includes(search) ||
      o.shippingAddress.city.toLowerCase().includes(q) ||
      (o.customDetails?.engraving && o.customDetails.engraving.toLowerCase().includes(q)) ||
      matchesPersonalization;

    const isCustomOrder = Boolean(
      o.isCustomPreservation ||
      o.customDetails ||
      (o.items &&
        o.items.some(
          (i) =>
            i.sku === 'RAM-CUSTOM-KEEP' ||
            (i as any).isCustomPreservation ||
            (i as any).customDetails ||
            (Array.isArray(i.personalization) && i.personalization.length > 0)
        ))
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

      {/* Dedicated Custom Order View (Shows Customer Photos, Names, Dates & Submitted Details) */}
      {statusFilter === 'custom_preservation' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#e6e2d8] rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#cda851]" />
              <span className="text-xs font-bold text-[#1c1b18]">
                Custom Orders ({filteredOrders.length})
              </span>
            </div>
            <button
              type="button"
              onClick={refreshFromDb}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#e6e2d8] bg-[#faf8f5] text-xs font-semibold text-gray-700 hover:bg-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDb ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingDb && orders.length === 0 ? (
            <MobileCardSkeleton count={2} />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No Custom Orders Yet"
              description="Custom orders with customer photos, names, and personalization details will appear here."
              secondaryAction={{
                label: 'Refresh Orders',
                onClick: refreshFromDb,
                icon: RefreshCw,
                loading: isLoadingDb
              }}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredOrders.map((ord) => {
                const personalizationEntries = ord.items.flatMap((it) =>
                  (Array.isArray(it.personalization) ? it.personalization : []).map((entry) => ({
                    itemName: it.productName,
                    entry
                  }))
                );
                const photoEntries = personalizationEntries.filter(
                  (p) => p.entry.type === 'photo' || Boolean(p.entry.filePath)
                );
                const detailEntries = personalizationEntries.filter(
                  (p) => p.entry.type !== 'photo' && !p.entry.filePath
                );
                const legacyPhotoUrl = ord.customDetails?.referencePhotoUrl || '';
                const allCustomNotes = ord.items
                  .map((it) => it.customNote)
                  .filter(Boolean)
                  .join(' • ');

                return (
                  <div
                    key={ord.id}
                    className="bg-white border border-[#e6e2d8] rounded-2xl p-4 shadow-2xs flex flex-col gap-3.5"
                  >
                    {/* Header: Order #, Status & Amount */}
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#f0ece3]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#1c1b18]">{ord.orderNumber}</span>
                          <StatusBadge status={ord.orderStatus} />
                        </div>
                        <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3 text-[#cda851]" />
                          <span>{formatOrderTimestamp(ord.createdAt)}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-[#1c1b18]">
                          ₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] font-bold uppercase text-emerald-700">
                          {ord.paymentStatus}
                        </p>
                      </div>
                    </div>

                    {/* Products Ordered */}
                    <div className="space-y-2">
                      {ord.items.map((item, idx) => (
                        <div
                          key={`${item.productId}_${idx}`}
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-[#faf8f5] border border-[#e6e2d8]"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.productName}
                              className="w-12 h-12 rounded-lg object-cover border border-[#e6e2d8] shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-white border border-[#e6e2d8] flex items-center justify-center text-[#cda851] shrink-0">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#1c1b18] truncate">{item.productName}</p>
                            <p className="text-[11px] text-gray-600 truncate">
                              {item.variantLabel || 'Standard'} • Qty {item.quantity}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Customer Uploaded Photos */}
                    {(photoEntries.length > 0 || legacyPhotoUrl) && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#855d14] flex items-center gap-1">
                          <Camera className="w-3.5 h-3.5" />
                          <span>Customer Uploaded Photos</span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {photoEntries.map((p, idx) => (
                            <PersonalizationPhotoThumb
                              key={`${p.entry.fieldId}_${idx}`}
                              entry={p.entry}
                              size="md"
                              onZoom={(url) =>
                                setZoomedPhoto({
                                  url,
                                  title: `${ord.orderNumber} • ${p.entry.label || 'Customer Photo'}`
                                })
                              }
                            />
                          ))}
                          {legacyPhotoUrl && (
                            <PersonalizationPhotoThumb
                              entry={{
                                fieldId: 'legacy_ref',
                                label: ord.customDetails?.referencePhotoName || 'Reference Photo',
                                type: 'photo',
                                value: legacyPhotoUrl,
                                filePath: legacyPhotoUrl
                              } as PersonalizationEntry}
                              size="md"
                              onZoom={(url) =>
                                setZoomedPhoto({
                                  url,
                                  title: `${ord.orderNumber} • Reference Photo`
                                })
                              }
                            />
                          )}
                        </div>
                      </div>
                    )}

                    {/* Submitted Names, Dates & Details */}
                    {(detailEntries.length > 0 || allCustomNotes || ord.customDetails?.engraving) && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Customer Details &amp; Personalization
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                          {detailEntries.map((p, idx) => (
                            <div
                              key={`${p.entry.fieldId}_${idx}`}
                              className="px-2.5 py-1.5 rounded-lg bg-[#faf8f5] border border-[#e6e2d8]"
                            >
                              <span className="block text-[10px] font-semibold text-gray-500">{p.entry.label}</span>
                              <span className="font-bold text-[#1c1b18] break-words">{p.entry.value}</span>
                            </div>
                          ))}
                          {ord.customDetails?.engraving && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-[#faf8f5] border border-[#e6e2d8]">
                              <span className="block text-[10px] font-semibold text-gray-500">Engraving</span>
                              <span className="font-bold text-[#1c1b18] break-words">{ord.customDetails.engraving}</span>
                            </div>
                          )}
                          {allCustomNotes && (
                            <div className="px-2.5 py-1.5 rounded-lg bg-[#faf8f5] border border-[#e6e2d8] sm:col-span-2">
                              <span className="block text-[10px] font-semibold text-gray-500">Customer Note</span>
                              <span className="font-semibold text-[#1c1b18] break-words">{allCustomNotes}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Customer Contact & Shipping Address */}
                    <div className="p-2.5 rounded-xl bg-[#faf8f5] border border-[#e6e2d8] text-xs space-y-0.5">
                      <p className="font-bold text-[#1c1b18]">
                        {ord.customerName}
                        {ord.customerPhone ? (
                          <span className="font-mono font-normal text-gray-600"> • {ord.customerPhone}</span>
                        ) : null}
                      </p>
                      {ord.customerEmail && (
                        <p className="text-[11px] text-gray-600 truncate">{ord.customerEmail}</p>
                      )}
                      {(ord.shippingAddress.street || ord.shippingAddress.city || ord.shippingAddress.pincode) && (
                        <p className="text-[11px] text-gray-700">
                          {[ord.shippingAddress.street, ord.shippingAddress.city, ord.shippingAddress.state]
                            .filter(Boolean)
                            .join(', ')}
                          {ord.shippingAddress.pincode ? ` - ${ord.shippingAddress.pincode}` : ''}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#f0ece3]">
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(ord)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#e6e2d8] bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#cda851]" />
                        Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(ord)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-[#2d2a24] text-xs font-bold text-[#cda851] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Full Order
                      </button>
                    </div>
                  </div>
                );
              })}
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
      </>
      )}

      {/* Photo Zoom Lightbox Modal for Custom Order Tab */}
      {zoomedPhoto && createPortal(
        <div
          className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-[#cda851]/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-[#faf8f5] border-b border-[#e6e2d8] flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1c1b18] flex items-center gap-1.5 truncate">
                <Camera className="w-4 h-4 text-[#cda851] shrink-0" />
                <span className="truncate">{zoomedPhoto.title}</span>
              </span>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center overflow-auto max-h-[72vh]">
              <img
                src={zoomedPhoto.url}
                alt={zoomedPhoto.title}
                className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-sm"
              />
            </div>
            <div className="p-3 bg-[#faf8f5] border-t border-[#e6e2d8] flex items-center justify-between gap-2 text-xs text-gray-600">
              <span>Customer photo for making this custom order.</span>
              <a
                href={zoomedPhoto.url}
                target="_blank"
                rel="noreferrer"
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c1b18] text-[#cda851] text-[11px] font-bold shrink-0 hover:bg-[#2d2a24]"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Order Detail Drawer (shared across all tabs, including Custom Order) */}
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
    </div>
  );
};
