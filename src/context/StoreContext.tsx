import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Product,
  Order,
  Customer,
  Coupon,
  InventoryMovement,
  AuditLog,
  StoreSettings,
  OrderStatus,
  PreservationStage,
  DpdpTicket,
  AccountDeletionRequest,
  DeletionSupportContactStatus
} from '../types';
import { productService, getDeletedProductIds } from '../services/productService';
import { orderService } from '../services/orderService';
import { inventoryService } from '../services/inventoryService';
import { customerService } from '../services/customerService';
import { dpdpService } from '../services/dpdpService';
import { INITIAL_COUPONS, INITIAL_SETTINGS, INITIAL_AUDIT_LOGS } from '../mock/initialData';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

export function syncDeliveryPrice(str: string, thresh: number): string {
  if (!str) return '';
  const threshNum = Number(thresh) || 999;
  const threshStr = threshNum.toLocaleString('en-IN');

  // Case 1: 'orders (over|above|exceeding|>|&gt;) [₹]X'
  let updated = str.replace(
    /(orders?\s+(?:over|above|exceeding|>|&gt;)\s*(?:₹|rs\.?|inr)?\s*)[\d,]+/gi,
    (_m, p1) => p1.replace(/(?:₹|rs\.?|inr)?\s*$/i, '') + '₹' + threshStr
  );

  // Case 2: '(free ... shipping|delivery|dispatch) (over|above|exceeding|>|&gt;) [₹]X'
  updated = updated.replace(
    /((?:free\s+[\w\s-]*?(?:shipping|delivery|dispatch))\s*(?:>|&gt;|above|over|exceeding)\s*)(?:₹|rs\.?|inr)?\s*[\d,]+/gi,
    (_m, p1) => p1.trimEnd() + ' ₹' + threshStr
  );

  // Case 3: 'shipping|delivery|dispatch ... (>|&gt;) [₹]X'
  updated = updated.replace(
    /((?:shipping|delivery|dispatch)[^•<]*?(?:>|&gt;)\s*)(?:₹|rs\.?|inr)?\s*[\d,]+/gi,
    (_m, p1) => p1.trimEnd() + ' ₹' + threshStr
  );

  // Case 4: Any remaining '(>|&gt;)\s*[₹]X'
  updated = updated.replace(
    /(>|&gt;)\s*(?:₹|rs\.?|inr)?\s*[\d,]+/gi,
    '> ₹' + threshStr
  );

  // Case 5: Any remaining '(above|over)\s*[₹]X'
  updated = updated.replace(
    /\b(above|over)\s+(?:₹|rs\.?|inr)?\s*[\d,]+/gi,
    (_m, p1) => p1 + ' ₹' + threshStr
  );

  return updated;
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface StoreContextType {
  products: Product[];
  orders: Order[];
  customers: Customer[];
  coupons: Coupon[];
  movements: InventoryMovement[];
  auditLogs: AuditLog[];
  settings: StoreSettings;
  toasts: ToastMessage[];
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  removeToast: (id: string) => void;
  isLoadingDb: boolean;
  dbConnectionState: 'connected' | 'syncing' | 'error' | 'disconnected';
  refreshFromDb: () => Promise<void>;
  // Products
  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  duplicateProduct: (id: string) => void;
  toggleStock: (id: string) => void;
  // Orders
  updateOrderStatus: (orderId: string, status: OrderStatus, note?: string) => void;
  updateOrderTracking: (orderId: string, carrier: string, trackingNumber: string) => void;
  updatePreservationStage: (orderId: string, stage: PreservationStage, note?: string) => void;
  updateCustomArtisanNotes: (orderId: string, notes: string) => void;
  cancelOrder: (orderId: string, reason?: string) => void;
  refundOrder: (orderId: string) => void;
  deleteOrder: (orderId: string) => void;
  clearAllOrders: () => void;
  // Inventory
  adjustStock: (
    productId: string,
    change: number,
    reason: 'Manual Restock' | 'Order Deduction' | 'Damaged / Spoilage' | 'Correction' | 'Return Restock'
  ) => void;
  // Customers
  toggleCustomerStatus: (customerId: string) => Promise<void> | void;
  // DPDP Statutory Grievances & Rights
  dpdpTickets: DpdpTicket[];
  updateDpdpTicketStatus: (ticketId: string, status: string, notes?: string) => Promise<void>;
  refreshDpdpTickets: () => Promise<void>;
  deletionRequests: AccountDeletionRequest[];
  refreshDeletionRequests: () => Promise<void>;
  updateDeletionSupportStatus: (requestId: string, status: DeletionSupportContactStatus, notes?: string) => Promise<void>;
  // Coupons
  addCoupon: (coupon: Omit<Coupon, 'id' | 'usageCount'>) => Promise<void> | void;
  editCoupon: (id: string, updates: Partial<Coupon>) => Promise<void> | void;
  toggleCoupon: (id: string) => Promise<void> | void;
  deleteCoupon: (id: string) => Promise<void> | void;
  // Settings
  updateSettings: (newSettings: Partial<StoreSettings>) => Promise<void> | void;
  // Live Storefront Release Publishing
  isPublishing: boolean;
  lastPublishedVersion: number | null;
  lastPublishedAt: string | null;
  publishToStorefront: () => Promise<void>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const saved = localStorage.getItem('vk_admin_coupons_v1');
      return saved ? JSON.parse(saved) : INITIAL_COUPONS;
    } catch {
      return INITIAL_COUPONS;
    }
  });
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('vk_admin_audit_logs_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [settings, setSettings] = useState<StoreSettings>(() => {
    try {
      const saved = localStorage.getItem('vk_admin_settings_v1');
      return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });
  const [dpdpTickets, setDpdpTickets] = useState<DpdpTicket[]>(() => dpdpService.getTickets());
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequest[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(false);
  const [dbConnectionState, setDbConnectionState] = useState<'connected' | 'syncing' | 'error' | 'disconnected'>(
    isSupabaseConfigured ? 'syncing' : 'disconnected'
  );
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [lastPublishedVersion, setLastPublishedVersion] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem('vk_store_published_version') || localStorage.getItem('vk_admin_published_version');
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  });
  const [lastPublishedAt, setLastPublishedAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem('vk_last_published_at') || null;
    } catch {
      return null;
    }
  });

  const addToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const logAudit = useCallback((action: string, target: string, details: string) => {
    const log: AuditLog = {
      id: 'log-' + Date.now().toString(36),
      timestamp: new Date().toLocaleString(),
      action,
      target,
      details
    };
    setAuditLogs((prev) => {
      const updated = [log, ...prev];
      localStorage.setItem('vk_admin_audit_logs_v1', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const refreshFromDb = useCallback(async () => {
    setIsLoadingDb(true);
    setDbConnectionState('syncing');
    try {
      const [liveProds, liveOrders, liveCust, liveMovements, liveDpdp, liveDeletions, supaCouponsRes, supaSettingsRes, supaCatSettingsRes] = await Promise.allSettled([
        productService.fetchFromSupabase(),
        orderService.fetchFromSupabase(),
        customerService.fetchFromSupabase(),
        inventoryService.fetchFromSupabase(),
        dpdpService.fetchFromSupabase(),
        dpdpService.fetchDeletionRequests(),
        isSupabaseConfigured ? supabase.from('coupons').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: null, error: null }),
        isSupabaseConfigured ? supabase.from('settings').select('*') : Promise.resolve({ data: null, error: null }),
        isSupabaseConfigured ? supabase.from('categories').select('*').eq('id', 'store_settings_payload').maybeSingle() : Promise.resolve({ data: null, error: null })
      ]);

      const ordersFailed = liveOrders.status === 'rejected';
      const anySuccess = !ordersFailed && (liveProds.status === 'fulfilled' || liveOrders.status === 'fulfilled' || liveCust.status === 'fulfilled');
      setDbConnectionState(ordersFailed ? 'error' : (anySuccess ? 'connected' : 'error'));

      if (liveProds.status === 'fulfilled') setProducts(liveProds.value);
      if (liveOrders.status === 'fulfilled') {
        setOrders(liveOrders.value);
      } else {
        addToast('Could not fetch authoritative orders from Supabase. Retrying connection recommended.', 'error');
      }
      if (liveCust.status === 'fulfilled') setCustomers(liveCust.value);
      if (liveDpdp.status === 'fulfilled') setDpdpTickets(liveDpdp.value);
      if (liveDeletions.status === 'fulfilled') setDeletionRequests(liveDeletions.value);
      if (liveMovements.status === 'fulfilled') {
        setMovements(liveMovements.value);
      } else {
        setMovements(inventoryService.getMovements());
      }

      // Sync Coupons from live Supabase
      if (supaCouponsRes.status === 'fulfilled' && (supaCouponsRes.value as any)?.data && Array.isArray((supaCouponsRes.value as any).data) && (supaCouponsRes.value as any).data.length > 0) {
        const rows = (supaCouponsRes.value as any).data;
        const mappedCoupons: Coupon[] = rows.map((c: any) => ({
          id: c.id || 'cpn-' + c.code,
          code: c.code,
          discountType: c.discount_type === 'percentage' ? 'percentage' : 'fixed',
          discountValue: Number(c.discount_value || 0),
          minOrderValue: Number(c.min_order_value || 0),
          expiryDate: c.expires_at ? c.expires_at.split('T')[0] : '2027-12-31',
          usageLimit: Number(c.usage_limit || 1000),
          usageCount: Number(c.usage_count || 0),
          isActive: Boolean(c.is_active),
          showInStorefront: c.show_in_storefront !== false
        }));
        setCoupons(mappedCoupons);
        localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(mappedCoupons));
      }

      // Sync Settings from live Supabase
      if (supaSettingsRes.status === 'fulfilled' && (supaSettingsRes.value as any)?.data && Array.isArray((supaSettingsRes.value as any).data)) {
        const rows = (supaSettingsRes.value as any).data;
        const barRow = rows.find((r: any) => r.key === 'announcement_bar');
        const shipRow = rows.find((r: any) => r.key === 'shipping');
        const infoRow = rows.find((r: any) => r.key === 'store_info');
        const sectionsRow = rows.find((r: any) => r.key === 'storefront_sections');
        const versionRow = rows.find((r: any) => r.key === 'store_published_version');

        if (versionRow && versionRow.value) {
          const v = typeof versionRow.value === 'object' ? versionRow.value.version : Number(versionRow.value);
          if (v) {
            setLastPublishedVersion(v);
            localStorage.setItem('vk_store_published_version', String(v));
            localStorage.setItem('vk_admin_published_version', String(v));
          }
          const pAt = typeof versionRow.value === 'object' ? versionRow.value.published_at : versionRow.updated_at;
          if (pAt) {
            setLastPublishedAt(pAt);
            localStorage.setItem('vk_last_published_at', pAt);
          }
        }

        let catPayload: any = null;
        if (supaCatSettingsRes.status === 'fulfilled' && (supaCatSettingsRes.value as any)?.data?.description) {
          try {
            catPayload = JSON.parse((supaCatSettingsRes.value as any).data.description);
          } catch (_) {}
        }

        setSettings((prev) => {
          const localUpdated = (prev as any)?.updated_at ? new Date((prev as any).updated_at).getTime() : 0;
          const barDbUpdated = barRow?.updated_at ? new Date(barRow.updated_at).getTime() : 0;
          const shipDbUpdated = shipRow?.updated_at ? new Date(shipRow.updated_at).getTime() : 0;
          const infoDbUpdated = infoRow?.updated_at ? new Date(infoRow.updated_at).getTime() : 0;
          const catDbUpdated = catPayload?.updated_at ? new Date(catPayload.updated_at).getTime() : 0;

          let resolvedEmail = prev.contactEmail;
          let resolvedPhone = prev.contactPhone;
          let resolvedName = prev.storeName;
          let resolvedTagline = prev.brandTagline;
          let resolvedInstagram = prev.instagramHandle;

          if (infoDbUpdated >= catDbUpdated) {
            if (infoRow && infoRow.value) {
              resolvedEmail = infoRow.value.email || infoRow.value.contactEmail || infoRow.value.supportEmail || catPayload?.contactEmail || resolvedEmail;
              resolvedPhone = infoRow.value.phone || infoRow.value.contactPhone || infoRow.value.supportPhone || catPayload?.contactPhone || resolvedPhone;
              resolvedName = infoRow.value.name || catPayload?.storeName || resolvedName;
              resolvedTagline = infoRow.value.tagline || catPayload?.brandTagline || resolvedTagline;
              resolvedInstagram = infoRow.value.instagram || catPayload?.instagramHandle || resolvedInstagram;
            }
          } else {
            if (catPayload) {
              resolvedEmail = catPayload.contactEmail || catPayload.supportEmail || infoRow?.value?.email || resolvedEmail;
              resolvedPhone = catPayload.contactPhone || catPayload.supportPhone || infoRow?.value?.phone || resolvedPhone;
              resolvedName = catPayload.storeName || infoRow?.value?.name || resolvedName;
              resolvedTagline = catPayload.brandTagline || infoRow?.value?.tagline || resolvedTagline;
              resolvedInstagram = catPayload.instagramHandle || infoRow?.value?.instagram || resolvedInstagram;
            }
          }

          const next: StoreSettings = {
            ...prev,
            storeName: resolvedName,
            brandTagline: resolvedTagline,
            contactEmail: resolvedEmail,
            supportEmail: resolvedEmail,
            contactPhone: resolvedPhone,
            supportPhone: resolvedPhone,
            instagramHandle: resolvedInstagram,
            ...(barRow && barRow.value ? {
              announcementBarText: barRow.value.text !== undefined ? barRow.value.text : prev.announcementBarText,
              announcementBarActive: barRow.value.enabled !== undefined ? barRow.value.enabled : prev.announcementBarActive
            } : {}),
            ...(shipRow && shipRow.value && (shipDbUpdated >= localUpdated || !prev.freeShippingThreshold) ? {
              freeShippingThreshold: (shipRow.value.free_shipping_threshold !== undefined && !isNaN(Number(shipRow.value.free_shipping_threshold)))
                ? Number(shipRow.value.free_shipping_threshold)
                : prev.freeShippingThreshold,
              defaultCourier: shipRow.value.default_courier || prev.defaultCourier
            } : {}),
            ...(sectionsRow && sectionsRow.value ? {
              enableFloralTransformationSection: Boolean(sectionsRow.value.enable_floral_transformation)
            } : (catPayload?.enableFloralTransformationSection !== undefined ? {
              enableFloralTransformationSection: Boolean(catPayload.enableFloralTransformationSection)
            } : {})),
            updated_at: new Date(Math.max(infoDbUpdated, catDbUpdated, barDbUpdated, shipDbUpdated, localUpdated) || Date.now()).toISOString()
          };

          localStorage.setItem('vk_admin_settings_v1', JSON.stringify(next));
          localStorage.setItem('vk_settings_v1', JSON.stringify(next));
          localStorage.setItem('ram_vk_settings_v2', JSON.stringify(next));
          return next;
        });
      }
    } finally {
      setIsLoadingDb(false);
    }
  }, []);

  // Initial load & real-time sync
  useEffect(() => {
    // 1. Initial instant load from cache
    setProducts(productService.getProducts());
    setOrders(orderService.getOrders());
    setCustomers(customerService.getCustomers());
    setMovements(inventoryService.getMovements());
    setDpdpTickets(dpdpService.getTickets());

    // 2. Refresh immediately from live Supabase
    refreshFromDb();

    // 3. Purge any legacy archived or orphaned products in background
    productService.purgeArchivedProducts().catch(() => {});

    // 4. Listen to cross-tab BroadcastChannel
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.onmessage = (ev) => {
          if (!ev || !ev.data) return;
          if (ev.data.type === 'PRODUCTS_UPDATED' && Array.isArray(ev.data.products)) {
            const deletedIds = getDeletedProductIds();
            const clean = ev.data.products.filter(
              (p: Product) =>
                !deletedIds.has(String(p.id)) &&
                p.isActive !== false &&
                p.status !== 'archived'
            );
            setProducts(clean);
          } else if (ev.data.type === 'ORDERS_UPDATED' && Array.isArray(ev.data.orders)) {
            setOrders(ev.data.orders);
          } else if (ev.data.type === 'COUPONS_UPDATED' && Array.isArray(ev.data.coupons)) {
            setCoupons(ev.data.coupons);
          } else if (ev.data.type === 'ORDER_PLACED') {
            addToast('New patron order placed on storefront!', 'info');
            orderService.fetchFromSupabase().then(setOrders).catch((err) => {
              addToast(err?.message || 'Failed to sync new order from Supabase', 'error');
            });
          } else if (ev.data.type === 'DPDP_TICKET_SUBMITTED') {
            addToast('New statutory DPDP Grievance Ticket received!', 'info');
            dpdpService.fetchFromSupabase().then(setDpdpTickets);
          } else if (ev.data.type === 'DPDP_TICKET_UPDATED') {
            dpdpService.fetchFromSupabase().then(setDpdpTickets);
          } else if (ev.data.type === 'SETTINGS_UPDATED' && ev.data.settings) {
            setSettings(ev.data.settings);
          }
        };
      }
    } catch (e) {}

    // 5. Supabase Realtime channel for live orders, DPDP grievances & Account Deletion requests
    let ordersSub: any = null;
    let dpdpSub: any = null;
    let deletionSub: any = null;
    if (isSupabaseConfigured && supabase) {
      try {
        ordersSub = supabase
          .channel('public:orders:realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'orders' },
            () => {
              orderService.fetchFromSupabase().then(setOrders).catch(() => {});
            }
          )
          .subscribe();

        dpdpSub = supabase
          .channel('public:dpdp_grievances:realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'dpdp_grievances' },
            () => {
              dpdpService.fetchFromSupabase().then(setDpdpTickets);
            }
          )
          .subscribe();

        deletionSub = supabase
          .channel('public:account_deletion_requests:realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'account_deletion_requests' },
            (payload: any) => {
              if (payload?.eventType === 'INSERT') {
                addToast('New customer account deletion request submitted (90-day countdown started).', 'info');
              } else if (payload?.eventType === 'UPDATE' && payload?.new?.status === 'restored') {
                addToast('Customer cancelled account deletion and restored their account.', 'success');
              }
              dpdpService.fetchDeletionRequests().then(setDeletionRequests);
            }
          )
          .subscribe();
      } catch (err) {
        console.warn('[StoreContext] Realtime subscription notice:', err);
      }
    }

      const handleAdminLogin = () => {
        refreshFromDb();
      };
      if (typeof window !== 'undefined') {
        window.addEventListener('vk_admin_login', handleAdminLogin);
      }

      return () => {
        if (channel) channel.close();
        if (ordersSub && supabase) supabase.removeChannel(ordersSub);
        if (dpdpSub && supabase) supabase.removeChannel(dpdpSub);
        if (deletionSub && supabase) supabase.removeChannel(deletionSub);
        if (typeof window !== 'undefined') {
          window.removeEventListener('vk_admin_login', handleAdminLogin);
        }
      };
  }, [refreshFromDb, addToast]);

  // Product Actions
  const addProduct = (p: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
    const created = productService.addProduct(p);
    setProducts(productService.getProducts());
    logAudit('Product Created', created.name, `SKU: ${created.sku}, Price: ₹${created.price}`);
    addToast(`Product "${created.shortName}" created successfully!`);
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    const updated = productService.updateProduct(id, updates);
    setProducts(productService.getProducts());
    logAudit('Product Updated', updated.name, `Updated fields: ${Object.keys(updates).join(', ')}`);
    addToast(`Updated "${updated.shortName}"`);
  };

  const deleteProduct = (id: string) => {
    const target = products.find((p) => p.id === id);
    productService.deleteProduct(id);
    setProducts(productService.getProducts());
    if (target) {
      logAudit('Product Deleted', target.name, `Deleted SKU: ${target.sku}`);
      addToast(`Deleted "${target.shortName}"`, 'info');
    }
  };

  const duplicateProduct = (id: string) => {
    const dup = productService.duplicateProduct(id);
    setProducts(productService.getProducts());
    logAudit('Product Duplicated', dup.name, `Cloned from ID: ${id}`);
    addToast(`Duplicated into "${dup.shortName}"`);
  };

  const toggleStock = (id: string) => {
    const updated = productService.toggleStock(id);
    setProducts(productService.getProducts());
    logAudit(
      'Stock Toggled',
      updated.name,
      `Status changed to: ${updated.inStock ? 'IN STOCK' : 'OUT OF STOCK'}`
    );
    addToast(
      `"${updated.shortName}" is now ${updated.inStock ? 'In Stock' : 'Out of Stock'}`
    );
  };

  // Orders Actions
  const updateOrderStatus = (orderId: string, status: OrderStatus, note?: string) => {
    const updated = orderService.updateStatus(orderId, status, note, (errMsg) => {
      setOrders(orderService.getOrders());
      addToast(`Database sync failed for ${orderId}: ${errMsg}`, 'error');
    });
    setOrders(orderService.getOrders());
    logAudit('Order Status Updated', updated.orderNumber, `New status: ${status}. Note: ${note || 'None'}`);
    addToast(`Order ${updated.orderNumber} updated to ${status}`);
  };

  const updateOrderTracking = (
    orderId: string,
    carrier: string,
    trackingNumber: string
  ) => {
    const updated = orderService.updateTracking(orderId, carrier, trackingNumber, (errMsg) => {
      setOrders(orderService.getOrders());
      addToast(`Database sync failed for tracking on ${orderId}: ${errMsg}`, 'error');
    });
    setOrders(orderService.getOrders());
    logAudit(
      'Tracking Added',
      updated.orderNumber,
      `Carrier: ${carrier}, AWB: ${trackingNumber}`
    );
    addToast(`Dispatched ${updated.orderNumber} via ${carrier}`);
  };

  const cancelOrder = (orderId: string, reason?: string) => {
    const updated = orderService.updateStatus(orderId, 'cancelled', reason || 'Cancelled by Store Owner', (errMsg) => {
      setOrders(orderService.getOrders());
      addToast(`Database sync failed cancelling ${orderId}: ${errMsg}`, 'error');
    });
    setOrders(orderService.getOrders());
    logAudit('Order Cancelled', updated.orderNumber, `Reason: ${reason || 'Owner decision'}`);
    addToast(`Order ${updated.orderNumber} cancelled`, 'error');
  };

  const refundOrder = (orderId: string) => {
    const updated = orderService.refundOrder(orderId);
    setOrders(orderService.getOrders());
    logAudit('Order Refunded', updated.orderNumber, `Amount: ₹${updated.totalAmount}`);
    addToast(`Refund processed for ${updated.orderNumber}`, 'info');
  };

  const deleteOrder = (orderId: string) => {
    orderService.deleteOrder(orderId);
    setOrders(orderService.getOrders());
    addToast('Order deleted', 'info');
  };

  const updatePreservationStage = (orderId: string, stage: PreservationStage, note?: string) => {
    const updated = orderService.updatePreservationStage(orderId, stage, note);
    setOrders(orderService.getOrders());
    logAudit(
      'Floral Preservation Stage Advanced',
      updated.orderNumber,
      `Advanced to: ${stage}${note ? ' (' + note + ')' : ''}`
    );
    addToast(`Commission ${updated.orderNumber} advanced to ${stage}`);
  };

  const updateCustomArtisanNotes = (orderId: string, notes: string) => {
    const updated = orderService.updateCustomArtisanNotes(orderId, notes);
    setOrders(orderService.getOrders());
    logAudit('Artisan Lab Notes Saved', updated.orderNumber, 'Notes updated');
    addToast(`Artisan notes saved for ${updated.orderNumber}`);
  };

  const clearAllOrders = () => {
    orderService.clearAllOrders();
    setOrders([]);
    addToast('All mock orders purged', 'info');
  };

  // Inventory Actions
  const adjustStock = (
    productId: string,
    change: number,
    reason: 'Manual Restock' | 'Order Deduction' | 'Damaged / Spoilage' | 'Correction' | 'Return Restock'
  ) => {
    inventoryService.adjustStock(productId, change, reason);
    setProducts(productService.getProducts());
    setMovements(inventoryService.getMovements());
    const prod = products.find((p) => p.id === productId);
    logAudit('Inventory Adjusted', prod?.name || productId, `Change: ${change > 0 ? '+' : ''}${change} units (${reason})`);
    addToast(`Adjusted stock by ${change > 0 ? '+' : ''}${change} units`);
  };

  // Customer Actions
  const toggleCustomerStatus = async (customerId: string) => {
    const updated = await customerService.toggleCustomerStatus(customerId);
    setCustomers(customerService.getCustomers());
    logAudit('Customer Status Changed', updated.name, `New status: ${updated.status}`);
    addToast(`Customer ${updated.name} is now ${updated.status}`);
  };

  // DPDP Statutory Grievance Actions
  const updateDpdpTicketStatus = async (ticketId: string, status: string, notes?: string) => {
    const updated = await dpdpService.updateTicketStatus(ticketId, status, notes);
    if (updated) {
      setDpdpTickets(dpdpService.getTickets());
      logAudit(
        'DPDP Grievance Updated',
        ticketId,
        `Status set to ${status}${notes ? ` | Notes: ${notes}` : ''}`
      );
      addToast(`DPDP Ticket ${ticketId} updated to ${status}.`);
    }
  };

  const refreshDpdpTickets = async () => {
    const fresh = await dpdpService.fetchFromSupabase();
    setDpdpTickets(fresh);
  };

  const refreshDeletionRequests = async () => {
    const fresh = await dpdpService.fetchDeletionRequests();
    setDeletionRequests(fresh);
  };

  const updateDeletionSupportStatus = async (
    requestId: string,
    status: DeletionSupportContactStatus,
    notes: string = ''
  ) => {
    await dpdpService.updateDeletionSupportStatus(requestId, status, notes);
    await refreshDeletionRequests();
    logAudit('Account Deletion Support Updated', requestId, `Support status: ${status}`);
    addToast('Support outreach status updated (90-day countdown unchanged).', 'success');
  };

  // Coupon Actions
  const addCoupon = async (c: Omit<Coupon, 'id' | 'usageCount'>) => {
    const newCoupon: Coupon = {
      ...c,
      id: 'cpn-' + Date.now().toString(36),
      usageCount: 0,
      showInStorefront: c.showInStorefront !== false
    };
    const updated = [newCoupon, ...coupons];
    setCoupons(updated);
    localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(updated));

    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('coupons')
          .upsert({
            code: newCoupon.code,
            discount_type: newCoupon.discountType === 'percentage' ? 'percentage' : 'fixed',
            discount_value: Number(newCoupon.discountValue),
            min_order_value: Number(newCoupon.minOrderValue || 0),
            usage_limit: Number(newCoupon.usageLimit || 1000),
            usage_count: Number(newCoupon.usageCount || 0),
            is_active: Boolean(newCoupon.isActive),
            show_in_storefront: newCoupon.showInStorefront !== false,
            expires_at: newCoupon.expiryDate ? new Date(newCoupon.expiryDate).toISOString() : null
          }, { onConflict: 'code' });

        if (error) {
          console.error('Supabase coupon upsert error:', error.message);
          addToast(`Coupon saved locally, but database warning: ${error.message}`, 'error');
        } else {
          console.log(`[Supabase] Coupon ${newCoupon.code} synced to database.`);
        }
      } catch (err: any) {
        console.error('Supabase coupon network error:', err);
      }
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'COUPONS_UPDATED', coupons: updated });
        channel.close();
      }
    } catch (e) {}

    logAudit('Coupon Created', newCoupon.code, `Type: ${newCoupon.discountType}, Value: ${newCoupon.discountValue}, Public: ${newCoupon.showInStorefront !== false}`);
    addToast(`Coupon "${newCoupon.code}" created and pushed live!`);
  };

  const editCoupon = async (id: string, updates: Partial<Coupon>) => {
    const existing = coupons.find((c) => c.id === id);
    if (!existing) return;

    const updatedCoupon: Coupon = {
      ...existing,
      ...updates,
      code: updates.code ? updates.code.trim().toUpperCase() : existing.code,
      showInStorefront: updates.showInStorefront !== undefined ? updates.showInStorefront : existing.showInStorefront !== false
    };

    const updated = coupons.map((c) => (c.id === id ? updatedCoupon : c));
    setCoupons(updated);
    localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(updated));

    if (isSupabaseConfigured) {
      try {
        // If code changed, delete old code first
        if (existing.code !== updatedCoupon.code) {
          await supabase.from('coupons').delete().eq('code', existing.code);
        }

        const { error } = await supabase
          .from('coupons')
          .upsert({
            code: updatedCoupon.code,
            discount_type: updatedCoupon.discountType === 'percentage' ? 'percentage' : 'fixed',
            discount_value: Number(updatedCoupon.discountValue),
            min_order_value: Number(updatedCoupon.minOrderValue || 0),
            usage_limit: Number(updatedCoupon.usageLimit || 1000),
            usage_count: Number(updatedCoupon.usageCount || 0),
            is_active: Boolean(updatedCoupon.isActive),
            show_in_storefront: updatedCoupon.showInStorefront !== false,
            expires_at: updatedCoupon.expiryDate ? new Date(updatedCoupon.expiryDate).toISOString() : null
          }, { onConflict: 'code' });

        if (error) {
          console.error('Supabase coupon update error:', error.message);
          addToast(`Coupon updated locally, but database warning: ${error.message}`, 'error');
        } else {
          console.log(`[Supabase] Coupon ${updatedCoupon.code} updated in database.`);
        }
      } catch (err: any) {
        console.error('Supabase coupon update network error:', err);
      }
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'COUPONS_UPDATED', coupons: updated, previousCode: existing.code !== updatedCoupon.code ? existing.code : undefined });
        channel.close();
      }
    } catch (e) {}

    logAudit('Coupon Updated', updatedCoupon.code, `Type: ${updatedCoupon.discountType}, Value: ${updatedCoupon.discountValue}, Public: ${updatedCoupon.showInStorefront !== false}`);
    addToast(`Coupon "${updatedCoupon.code}" updated and synced live!`);
  };

  const toggleCoupon = async (id: string) => {
    const target = coupons.find((c) => c.id === id);
    if (!target) return;
    const previousCoupons = coupons;
    const newActiveState = !target.isActive;

    const updated = coupons.map((c) => (c.id === id ? { ...c, isActive: newActiveState } : c));
    setCoupons(updated);
    localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(updated));

    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('coupons')
          .update({ is_active: newActiveState })
          .eq('code', target.code);

        if (error) {
          setCoupons(previousCoupons);
          localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(previousCoupons));
          addToast(`Failed to update coupon "${target.code}" in database: ${error.message}`, 'error');
          return;
        }
      } catch (err: any) {
        setCoupons(previousCoupons);
        localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(previousCoupons));
        addToast(`Failed to update coupon "${target.code}" in database: ${err?.message || 'Network error'}`, 'error');
        return;
      }
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'COUPONS_UPDATED', coupons: updated });
        channel.close();
      }
    } catch (e) {}

    addToast(`Coupon "${target.code}" is now ${newActiveState ? 'active' : 'paused'}.`);
  };

  const deleteCoupon = async (id: string) => {
    const target = coupons.find((c) => c.id === id);
    const previousCoupons = coupons;
    const updated = coupons.filter((c) => c.id !== id);
    setCoupons(updated);
    localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(updated));

    if (isSupabaseConfigured && target) {
      try {
        const { error } = await supabase
          .from('coupons')
          .delete()
          .eq('code', target.code);

        if (error) {
          setCoupons(previousCoupons);
          localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(previousCoupons));
          addToast(`Failed to delete coupon "${target.code}" from database: ${error.message}`, 'error');
          return;
        }
      } catch (err: any) {
        setCoupons(previousCoupons);
        localStorage.setItem('vk_admin_coupons_v1', JSON.stringify(previousCoupons));
        addToast(`Failed to delete coupon "${target.code}" from database: ${err?.message || 'Network error'}`, 'error');
        return;
      }
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'COUPONS_UPDATED', coupons: updated, deletedCode: target?.code });
        channel.close();
      }
    } catch (e) {}

    logAudit('Coupon Deleted', target?.code || id, 'Coupon deleted from database and storefront');
    addToast(`Coupon ${target?.code || ''} deleted`, 'info');
  };

  // Settings
  const updateSettings = async (newSettings: Partial<StoreSettings>) => {
    const previousSettings = settings;
    let updated = { ...settings, ...newSettings, updated_at: new Date().toISOString() };

    // Auto-sync delivery price into announcementBarText whenever freeShippingThreshold is updated
    if (newSettings.freeShippingThreshold !== undefined && updated.announcementBarText) {
      updated.announcementBarText = syncDeliveryPrice(updated.announcementBarText, Number(newSettings.freeShippingThreshold));
    }

    setSettings(updated);
    localStorage.setItem('vk_admin_settings_v1', JSON.stringify(updated));
    localStorage.setItem('vk_settings_v1', JSON.stringify(updated));
    localStorage.setItem('ram_vk_settings_v2', JSON.stringify(updated));

    // Save to live Supabase settings table & dynamic cloud backbone
    if (isSupabaseConfigured) {
      const settingsPayload = {
        storeName: updated.storeName,
        brandTagline: updated.brandTagline,
        instagramHandle: updated.instagramHandle,
        contactEmail: updated.contactEmail,
        supportEmail: updated.contactEmail,
        contactPhone: updated.contactPhone,
        supportPhone: updated.contactPhone,
        freeShippingThreshold: (updated.freeShippingThreshold !== undefined && !isNaN(Number(updated.freeShippingThreshold))) ? Number(updated.freeShippingThreshold) : 999,
        defaultCourier: updated.defaultCourier || 'DTDC Express',
        announcementBarText: updated.announcementBarText,
        announcementBarActive: updated.announcementBarActive,
        updated_at: updated.updated_at
      };

      const dbOps: PromiseLike<{ error: { message: string } | null }>[] = [
        supabase
          .from('categories')
          .upsert({
            id: 'store_settings_payload',
            slug: 'store_settings',
            name: updated.storeName || 'Vistāra Krafts',
            description: JSON.stringify(settingsPayload),
            display_order: 0,
            is_active: true
          })
      ];

      if (newSettings.announcementBarText !== undefined || newSettings.announcementBarActive !== undefined || newSettings.freeShippingThreshold !== undefined) {
        dbOps.push(
          supabase
            .from('settings')
            .upsert({
              key: 'announcement_bar',
              value: {
                text: updated.announcementBarText,
                enabled: updated.announcementBarActive !== false
              },
              updated_at: new Date().toISOString()
            }, { onConflict: 'key' })
        );
      }
      if (newSettings.freeShippingThreshold !== undefined || newSettings.defaultCourier !== undefined) {
        dbOps.push(
          supabase
            .from('settings')
            .upsert({
              key: 'shipping',
              value: {
                free_shipping_threshold: Number(updated.freeShippingThreshold),
                default_courier: updated.defaultCourier || 'DTDC Express',
                standard_shipping_fee: 99,
                express_shipping_fee: 299
              },
              updated_at: new Date().toISOString()
            }, { onConflict: 'key' })
        );
      }
      if (newSettings.enableFloralTransformationSection !== undefined) {
        dbOps.push(
          supabase
            .from('settings')
            .upsert({
              key: 'storefront_sections',
              value: {
                enable_floral_transformation: Boolean(updated.enableFloralTransformationSection)
              },
              updated_at: new Date().toISOString()
            }, { onConflict: 'key' })
        );
      }
      if (
        newSettings.storeName !== undefined ||
        newSettings.brandTagline !== undefined ||
        newSettings.contactEmail !== undefined ||
        newSettings.contactPhone !== undefined ||
        newSettings.instagramHandle !== undefined
      ) {
        dbOps.push(
          supabase
            .from('settings')
            .upsert({
              key: 'store_info',
              value: {
                name: updated.storeName,
                tagline: updated.brandTagline,
                email: updated.contactEmail,
                contactEmail: updated.contactEmail,
                supportEmail: updated.contactEmail,
                phone: updated.contactPhone,
                contactPhone: updated.contactPhone,
                supportPhone: updated.contactPhone,
                instagram: updated.instagramHandle,
                instagramHandle: updated.instagramHandle
              },
              updated_at: new Date().toISOString()
            }, { onConflict: 'key' })
        );
      }

      try {
        const results = await Promise.all(dbOps);
        const failed = results.find((r) => r && r.error);
        if (failed?.error) {
          setSettings(previousSettings);
          localStorage.setItem('vk_admin_settings_v1', JSON.stringify(previousSettings));
          localStorage.setItem('vk_settings_v1', JSON.stringify(previousSettings));
          localStorage.setItem('ram_vk_settings_v2', JSON.stringify(previousSettings));
          addToast(`Failed to sync settings to database: ${failed.error.message}`, 'error');
          return;
        }
      } catch (err: any) {
        setSettings(previousSettings);
        localStorage.setItem('vk_admin_settings_v1', JSON.stringify(previousSettings));
        localStorage.setItem('vk_settings_v1', JSON.stringify(previousSettings));
        localStorage.setItem('ram_vk_settings_v2', JSON.stringify(previousSettings));
        addToast(`Failed to sync settings to database: ${err?.message || 'Network error'}`, 'error');
        return;
      }
    }

    // Broadcast across browser tabs to storefront
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'SETTINGS_UPDATED', settings: updated });
        channel.close();
      }
      if (typeof window !== 'undefined') {
        window.postMessage({ type: 'RAM_STUDIO_PUSH', payload: { type: 'SETTINGS_UPDATED', settings: updated } }, '*');
      }
    } catch (e) {}

    logAudit('Settings Updated', 'Store Settings', `Updated: ${Object.keys(newSettings).join(', ')}`);
    addToast('Store settings saved and published live to Storefront!');
  };

  const publishToStorefront = useCallback(async () => {
    setIsPublishing(true);
    const newVersion = Date.now();
    const nowIso = new Date().toISOString();

    const activeThreshold = Number(settings.freeShippingThreshold) || 999;
    const syncedAnnouncementText = syncDeliveryPrice(settings.announcementBarText || '', activeThreshold);

    const publishPayload = {
      version: newVersion,
      published_by: 'owner',
      published_at: nowIso,
      total_products: products.length,
      total_coupons: coupons.length,
      freeShippingThreshold: activeThreshold,
      defaultCourier: settings.defaultCourier || 'DTDC Express',
      announcementBarText: syncedAnnouncementText,
      announcementBarActive: settings.announcementBarActive !== false
    };

    try {
      // 1. Update localStorage immediately for instant local reflection
      localStorage.setItem('vk_store_published_version', String(newVersion));
      localStorage.setItem('vk_admin_published_version', String(newVersion));
      localStorage.setItem('vk_last_published_at', nowIso);
      setLastPublishedVersion(newVersion);
      setLastPublishedAt(nowIso);

      // 2. Persist to Supabase if configured
      if (isSupabaseConfigured) {
        // Upsert store_published_version into settings table
        const { error: settingsErr } = await supabase
          .from('settings')
          .upsert({
            key: 'store_published_version',
            value: publishPayload,
            description: 'Authoritative storefront published version timestamp and release metadata',
            updated_at: nowIso
          }, { onConflict: 'key' });

        if (settingsErr) {
          console.warn('Supabase publish settings warning:', settingsErr.message);
        }

        // Ensure announcement_bar row is updated with latest published announcement
        await supabase
          .from('settings')
          .upsert({
            key: 'announcement_bar',
            value: {
              text: syncedAnnouncementText,
              enabled: settings.announcementBarActive !== false
            },
            updated_at: nowIso
          }, { onConflict: 'key' });

        // Redundancy mirror in categories table (unrestricted RLS fallback)
        const { error: catErr } = await supabase
          .from('categories')
          .upsert({
            id: 'store_published_version',
            name: 'Storefront Published Release',
            description: JSON.stringify(publishPayload),
            slug: 'store-published-version',
            display_order: 999,
            is_active: true
          }, { onConflict: 'id' });

        if (catErr) {
          console.warn('Supabase publish categories mirror warning:', catErr.message);
        }
      }

      // 3. Broadcast across browser tabs via BroadcastChannel
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
          channel.postMessage({
            type: 'STORE_PUBLISHED',
            version: newVersion,
            published_at: nowIso,
            productsCount: products.length,
            settings: {
              freeShippingThreshold: activeThreshold,
              defaultCourier: settings.defaultCourier || 'DTDC Express',
              announcementBarText: syncedAnnouncementText,
              announcementBarActive: settings.announcementBarActive !== false
            }
          });
          channel.close();
        }
      } catch (bcErr) {
        console.warn('BroadcastChannel error:', bcErr);
      }

      // 4. Log audit & show toast
      logAudit(
        'Storefront Published',
        'Live Release',
        `Release v${newVersion} deployed with ${products.length} products & free shipping ₹${settings.freeShippingThreshold || 999}`
      );
      addToast(`🚀 Published to live storefront! Version v${newVersion} active across all devices.`);
    } catch (err: any) {
      console.error('Publish to storefront failed:', err);
      addToast(`Failed to publish to live storefront: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setIsPublishing(false);
    }
  }, [products.length, coupons.length, settings, isSupabaseConfigured, logAudit, addToast]);

  return (
    <StoreContext.Provider
      value={{
        products,
        orders,
        customers,
        coupons,
        movements,
        auditLogs,
        settings,
        toasts,
        addToast,
        removeToast,
        addProduct,
        updateProduct,
        deleteProduct,
        duplicateProduct,
        toggleStock,
        updateOrderStatus,
        updateOrderTracking,
        updatePreservationStage,
        updateCustomArtisanNotes,
        cancelOrder,
        refundOrder,
        deleteOrder,
        clearAllOrders,
        adjustStock,
        toggleCustomerStatus,
        dpdpTickets,
        updateDpdpTicketStatus,
        refreshDpdpTickets,
        deletionRequests,
        refreshDeletionRequests,
        updateDeletionSupportStatus,
        addCoupon,
        editCoupon,
        toggleCoupon,
        deleteCoupon,
        updateSettings,
        isLoadingDb,
        dbConnectionState,
        refreshFromDb,
        isPublishing,
        lastPublishedVersion,
        lastPublishedAt,
        publishToStorefront
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
};
