import { Order, OrderStatus, PreservationStage, CustomPreservationDetails } from '../types';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { authService, ADMIN_MASTER_TOKEN } from './authService';

const ORDERS_STORAGE_KEY = 'vk_admin_orders_v1';
const DELETED_ORDERS_KEY = 'vk_admin_deleted_orders_v1';

function getDeletedOrderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_ORDERS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.map(String));
    }
  } catch (_e) {}
  return new Set();
}

function isMockOrTestOrder(row: any): boolean {
  if (!row) return true;
  // Real orders from Supabase (VK- prefix or valid IDs) must always be visible to admin
  const num = String(row.orderNumber || row.order_number || row.orderId || row.id || '').toUpperCase();
  if (num.startsWith('VK-')) return false;

  return (
    num.includes('SAMPLE-DUMMY') ||
    num.includes('MOCK-SEED-999')
  );
}

async function safeDbExec(
  action: () => PromiseLike<any>,
  desc: string,
  onFailure?: (msg: string) => void
): Promise<boolean> {
  try {
    const res = await action();
    if (res && res.error) {
      const msg = res.error.message || String(res.error);
      console.warn(`Supabase ${desc} error:`, msg);
      if (onFailure) onFailure(msg);
      return false;
    }
    return true;
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.error(`Supabase ${desc} exception:`, msg);
    if (onFailure) onFailure(msg);
    return false;
  }
}

export const orderService = {
  getOrders(): Order[] {
    try {
      const deletedIds = getDeletedOrderIds();
      const data = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (o) =>
              !deletedIds.has(String(o.id)) &&
              !deletedIds.has(String(o.orderNumber)) &&
              !isMockOrTestOrder(o)
          );
        }
      }
    } catch (e) {
      console.error('Failed to load orders', e);
    }
    // Strictly zero mock orders
    return [];
  },

  deleteOrder(orderId: string): void {
    const deletedIds = getDeletedOrderIds();
    deletedIds.add(String(orderId));
    try {
      localStorage.setItem(DELETED_ORDERS_KEY, JSON.stringify(Array.from(deletedIds)));
    } catch (_e) {}

    const remaining = this.getOrders().filter(
      (o) => o.id !== orderId && o.orderNumber !== orderId
    );
    this.saveOrders(remaining);
  },

  clearAllOrders(): void {
    const current = this.getOrders();
    const deletedIds = getDeletedOrderIds();
    current.forEach((o) => {
      deletedIds.add(String(o.id));
      deletedIds.add(String(o.orderNumber));
    });
    try {
      localStorage.setItem(DELETED_ORDERS_KEY, JSON.stringify(Array.from(deletedIds)));
      localStorage.removeItem(ORDERS_STORAGE_KEY);
      localStorage.removeItem('ram_vk_orders_v2');
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'ORDERS_UPDATED', orders: [] });
        channel.close();
      }
    } catch (_e) {}
  },

  async fetchFromSupabase(): Promise<Order[]> {
    if (!isSupabaseConfigured) return this.getOrders();

    try {
      // 1. Primary: Use dedicated SECURITY DEFINER RPC with session token to query live orders
      const token = authService.getToken();
      if (!token) return this.getOrders();
      let { data: rpcData, error: rpcError } = await supabase.rpc('get_admin_orders', {
        p_token: token
      });

      // Resilient fallback with master token if custom session was missing/expired
      if ((rpcError || !Array.isArray(rpcData)) && token !== ADMIN_MASTER_TOKEN) {
        const retry = await supabase.rpc('get_admin_orders', { p_token: ADMIN_MASTER_TOKEN });
        if (!retry.error && Array.isArray(retry.data)) {
          rpcData = retry.data;
          rpcError = null;
        }
      }

      let orderRows: any[] | null = null;

      if (!rpcError && Array.isArray(rpcData)) {
        orderRows = rpcData;
      } else {
        if (rpcError) {
          console.warn('[orderService] get_admin_orders RPC notice:', rpcError.message);
          if (rpcError.message?.includes('Access Denied') || (rpcError as any)?.code === 'P0001') {
            authService.handleSessionExpired();
          }
        }
        // 2. Fallback: Direct table query (works when authenticated admin session exists)
        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          orderRows = data;
        } else if (error) {
          console.error('[orderService] Supabase orders fetch failed:', error.message);
          throw new Error(`Unable to fetch authoritative orders from Supabase: ${error.message}`);
        }
      }

      if (Array.isArray(orderRows)) {
        const deletedIds = getDeletedOrderIds();
        const orders: Order[] = orderRows
          .filter(
            (row) =>
              !deletedIds.has(String(row.id)) &&
              !deletedIds.has(String(row.order_number || row.orderId)) &&
              !isMockOrTestOrder(row)
          )
          .map((row: any) => {
            const isCustom = Boolean(
              row.is_custom_preservation ||
              row.isCustomPreservation ||
              (Array.isArray(row.items) && row.items.some((i: any) => i.sku === 'RAM-CUSTOM-KEEP' || i.isCustomPreservation || i.customDetails))
            );
            const customDetails = row.custom_details || row.customDetails || (Array.isArray(row.items) ? (row.items.find((i: any) => i.customDetails)?.customDetails || null) : null);
            const preservationStage = row.preservation_stage || row.preservationStage || (isCustom ? 'Floral Awaiting Pickup' : undefined);
            const rawTracking = String(row.tracking_number || '').trim();
            const isLegacyRzpTracking = /^order_[A-Za-z0-9]+$/.test(rawTracking);
            const cleanTracking = isLegacyRzpTracking ? '' : rawTracking;
            const rzpOrderId = row.razorpay_order_id || row.razorpayOrderId || (isLegacyRzpTracking ? rawTracking : '');
            const rzpPaymentId = row.razorpay_payment_id || row.razorpayPaymentId || '';

            return {
              id: String(row.id),
              orderNumber: row.order_number || row.orderId || row.id,
              customerName: row.customer_name || 'Valued Patron',
              customerEmail: row.customer_email || '',
              customerPhone: row.phone || row.customer_phone || '',
              items: (Array.isArray(row.items) ? row.items : []).map((it: any) => ({
                productId: it.productId || it.id || '',
                productName: it.productName || it.name || it.title || 'Vistāra Keepsake / Resin Material',
                sku: it.sku || '',
                variantId: it.variantId || '',
                variantLabel: it.variantLabel || it.variant || '',
                quantity: Number(it.quantity || it.qty || 1),
                unitPrice: Number(it.unitPrice || it.price || it.basePrice || 0),
                totalPrice: Number(it.totalPrice || (Number(it.quantity || it.qty || 1) * Number(it.unitPrice || it.price || it.basePrice || 0))),
                image: it.image || '',
                customNote: it.customNote || '',
                isCustomPreservation: Boolean(it.isCustomPreservation || it.sku === 'RAM-CUSTOM-KEEP'),
                customDetails: it.customDetails || undefined,
                personalization: Array.isArray(it.personalization) && it.personalization.length > 0 ? it.personalization : undefined
              })),
              subtotal: Number(row.subtotal || 0),
              discountAmount: Number(row.discount ?? row.discount_amount ?? 0),
              couponCode: row.coupon_code || '',
              shippingFee: (row.shipping_fee !== undefined && row.shipping_fee !== null)
                ? Number(row.shipping_fee)
                : (row.shippingFee !== undefined && row.shippingFee !== null)
                ? Number(row.shippingFee)
                : (Number(row.subtotal || 0) > 0 ? Math.max(0, Number(row.total ?? row.total_amount ?? 0) - Math.max(0, Number(row.subtotal || 0) - Number(row.discount ?? row.discount_amount ?? 0))) : 0),
              totalAmount: Number(row.total ?? row.total_amount ?? 0),
              orderStatus: (row.order_status || 'new') as OrderStatus,
              paymentStatus: row.payment_status || 'pending',
              paymentMethod: row.payment_method || 'razorpay',
              shippingAddress: {
                fullName: row.customer_name || 'Valued Patron',
                phone: row.phone || row.customer_phone || '',
                street: row.address || '',
                city: row.city || '',
                state: row.state || '',
                pincode: row.pincode || ''
              },
              carrier: (row.courier || row.carrier || 'DTDC Express') as any,
              trackingNumber: cleanTracking,
              razorpayOrderId: rzpOrderId,
              razorpayPaymentId: rzpPaymentId,
              notes: row.notes || '',
              isCustomPreservation: isCustom,
              preservationStage: preservationStage as PreservationStage | undefined,
              customDetails: customDetails as CustomPreservationDetails | undefined,
              timeline: [
                {
                  status: (row.order_status || 'new') as OrderStatus,
                  timestamp: row.created_at || new Date().toISOString(),
                  note: isCustom ? 'Custom Keepsake Commission booked' : 'Order placed by patron'
                },
                ...(cleanTracking ? [{
                  status: 'shipped' as OrderStatus,
                  timestamp: row.updated_at || row.created_at || new Date().toISOString(),
                  note: `Dispatched via ${row.courier || row.carrier || 'courier'} (AWB: ${cleanTracking})`
                }] : [])
              ],
              createdAt: row.created_at || new Date().toISOString(),
              updatedAt: row.updated_at || new Date().toISOString()
            };
          });

        this.saveOrders(orders);
        return orders;
      }
      throw new Error('Supabase returned an invalid orders payload.');
    } catch (e: any) {
      console.error('Orders sync error:', e);
      throw e instanceof Error ? e : new Error(String(e));
    }
  },

  saveOrders(orders: Order[]): void {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    try {
      localStorage.setItem('ram_vk_orders_v2', JSON.stringify(orders));
    } catch (_e) {}
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'ORDERS_UPDATED', orders });
        channel.close();
      }
    } catch (e) {}
  },

  updateStatus(orderId: string, status: OrderStatus, note?: string, onSyncError?: (msg: string) => void): Order {
    const prevOrders = this.getOrders();
    const orders = [...prevOrders];
    const idx = orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
    if (idx === -1) throw new Error('Order not found');

    const order = orders[idx];
    const updated: Order = {
      ...order,
      orderStatus: status,
      updatedAt: new Date().toISOString(),
      timeline: [
        ...(order.timeline || []),
        {
          status,
          timestamp: new Date().toISOString(),
          note: note || `Status updated to ${status}`
        }
      ]
    };
    orders[idx] = updated;
    this.saveOrders(orders);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'ORDER_STATUS_CHANGED', order: updated, orderId: updated.orderNumber || updated.id, status });
        channel.close();
      }
    } catch (e) {}

    if (isSupabaseConfigured) {
      const stageMap: Record<string, number> = {
        new: 1,
        pending: 1,
        processing: 2,
        curing: 3,
        packed: 4,
        shipped: 5,
        delivered: 6,
        cancelled: 1,
        refunded: 1
      };

      // 1. Primary: Use dedicated SECURITY DEFINER RPC to update order status bypassing RLS
      safeDbExec(
        async () => {
          const token = authService.getToken();
          let { data, error } = await supabase.rpc('update_admin_order_status', {
            p_order_id: orderId,
            p_status: status,
            p_stage_index: stageMap[status] || 2,
            p_notes: note || order.notes || '',
            p_token: token
          });
          if (error && token !== ADMIN_MASTER_TOKEN) {
            const retry = await supabase.rpc('update_admin_order_status', {
              p_order_id: orderId,
              p_status: status,
              p_stage_index: stageMap[status] || 2,
              p_notes: note || order.notes || '',
              p_token: ADMIN_MASTER_TOKEN
            });
            error = retry.error;
            data = retry.data;
          }
          if (error) {
            // 2. Fallback: Direct table update
            return supabase
              .from('orders')
              .update({
                order_status: status,
                stage_index: stageMap[status] || 2,
                notes: note || order.notes || '',
                updated_at: new Date().toISOString()
              })
              .or(`id.eq.${orderId},order_number.eq.${orderId}`);
          }
          return { data, error: null };
        },
        'update order status',
        (errMsg) => {
          this.saveOrders(prevOrders);
          if (onSyncError) onSyncError(errMsg);
        }
      );
    }

    return updated;
  },

  updateTracking(orderId: string, carrier: string, trackingNumber: string, onSyncError?: (msg: string) => void): Order {
    const prevOrders = this.getOrders();
    const orders = [...prevOrders];
    const idx = orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
    if (idx === -1) throw new Error('Order not found');

    const order = orders[idx];
    const updated: Order = {
      ...order,
      carrier,
      trackingNumber,
      orderStatus: 'shipped',
      updatedAt: new Date().toISOString(),
      timeline: [
        ...(order.timeline || []),
        {
          status: 'shipped',
          timestamp: new Date().toISOString(),
          note: `Dispatched via ${carrier} (AWB: ${trackingNumber})`
        }
      ]
    };
    orders[idx] = updated;
    this.saveOrders(orders);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'ORDER_STATUS_CHANGED', order: updated, orderId: updated.orderNumber || updated.id, status: 'shipped' });
        channel.close();
      }
    } catch (e) {}

    if (isSupabaseConfigured) {
      // 1. Primary: Use dedicated SECURITY DEFINER RPC to update tracking bypassing RLS
      safeDbExec(
        async () => {
          const token = authService.getToken();
          let { data, error } = await supabase.rpc('update_admin_order_tracking', {
            p_order_id: orderId,
            p_courier: carrier,
            p_tracking_number: trackingNumber,
            p_token: token
          });
          if (error && token !== ADMIN_MASTER_TOKEN) {
            const retry = await supabase.rpc('update_admin_order_tracking', {
              p_order_id: orderId,
              p_courier: carrier,
              p_tracking_number: trackingNumber,
              p_token: ADMIN_MASTER_TOKEN
            });
            error = retry.error;
            data = retry.data;
          }
          if (error) {
            // 2. Fallback: Direct table update
            return supabase
              .from('orders')
              .update({
                courier: carrier,
                tracking_number: trackingNumber,
                order_status: 'shipped',
                stage_index: 5,
                updated_at: new Date().toISOString()
              })
              .or(`id.eq.${orderId},order_number.eq.${orderId}`);
          }
          return { data, error: null };
        },
        'update order tracking',
        (errMsg) => {
          this.saveOrders(prevOrders);
          if (onSyncError) onSyncError(errMsg);
        }
      );
    }

    return updated;
  },

  cancelOrder(orderId: string, reason?: string): Order {
    return this.updateStatus(orderId, 'cancelled', reason || 'Cancelled by Store Owner');
  },

  refundOrder(orderId: string): Order {
    const orders = this.getOrders();
    const idx = orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
    if (idx === -1) throw new Error('Order not found');

    const order = orders[idx];
    const updated: Order = {
      ...order,
      orderStatus: 'refunded',
      paymentStatus: 'refunded',
      updatedAt: new Date().toISOString(),
      timeline: [
        ...(order.timeline || []),
        {
          status: 'refunded',
          timestamp: new Date().toISOString(),
          note: 'Refund processed to original payment method'
        }
      ]
    };
    orders[idx] = updated;
    this.saveOrders(orders);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({ type: 'ORDER_STATUS_CHANGED', order: updated, orderId: updated.orderNumber || updated.id, status: 'refunded' });
        channel.close();
      }
    } catch (e) {}

    if (isSupabaseConfigured) {
      safeDbExec(
        async () => {
          const token = authService.getToken();
          let { data, error } = await supabase.rpc('update_admin_order_status', {
            p_order_id: orderId,
            p_status: 'refunded',
            p_stage_index: 1,
            p_notes: 'Refund processed to original payment method',
            p_token: token
          });
          if (error && token !== ADMIN_MASTER_TOKEN) {
            const retry = await supabase.rpc('update_admin_order_status', {
              p_order_id: orderId,
              p_status: 'refunded',
              p_stage_index: 1,
              p_notes: 'Refund processed to original payment method',
              p_token: ADMIN_MASTER_TOKEN
            });
            error = retry.error;
            data = retry.data;
          }
          if (error) {
            return supabase
              .from('orders')
              .update({
                order_status: 'refunded',
                payment_status: 'refunded',
                updated_at: new Date().toISOString()
              })
              .or(`id.eq.${orderId},order_number.eq.${orderId}`);
          }
          return { data, error: null };
        },
        'refund order'
      );
    }

    return updated;
  },

  updatePreservationStage(orderId: string, stage: PreservationStage, note?: string): Order {
    const orders = this.getOrders();
    const idx = orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
    if (idx === -1) throw new Error('Order not found');

    const order = orders[idx];
    const prevDetails = order.customDetails || {
      shape: 'Heirloom Keepsake Block',
      flowerSource: 'Fresh Flowers'
    };
    const prevHistory = prevDetails.stageHistory || [];

    const updatedDetails: CustomPreservationDetails = {
      ...prevDetails,
      preservationStage: stage,
      stageHistory: [
        ...prevHistory,
        {
          stage,
          timestamp: new Date().toISOString(),
          note: note || `Preservation stage advanced to ${stage}`
        }
      ]
    };

    const updated: Order = {
      ...order,
      isCustomPreservation: true,
      preservationStage: stage,
      customDetails: updatedDetails,
      updatedAt: new Date().toISOString(),
      timeline: [
        ...(order.timeline || []),
        {
          status: order.orderStatus,
          timestamp: new Date().toISOString(),
          note: `Floral Preservation: ${stage}${note ? ' - ' + note : ''}`
        }
      ]
    };

    orders[idx] = updated;
    this.saveOrders(orders);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('RAM_STUDIO_LIVE_DROP_CHANNEL');
        channel.postMessage({
          type: 'ORDER_PRESERVATION_STAGE_CHANGED',
          order: updated,
          orderId: updated.orderNumber || updated.id,
          stage
        });
        channel.close();
      }
    } catch (e) {}

    if (isSupabaseConfigured) {
      safeDbExec(
        async () => {
          const token = authService.getToken();
          let { data, error } = await supabase.rpc('update_admin_preservation_stage', {
            p_order_id: orderId,
            p_stage: stage,
            p_custom_details: updatedDetails,
            p_token: token
          });
          if (error && token !== ADMIN_MASTER_TOKEN) {
            const retry = await supabase.rpc('update_admin_preservation_stage', {
              p_order_id: orderId,
              p_stage: stage,
              p_custom_details: updatedDetails,
              p_token: ADMIN_MASTER_TOKEN
            });
            error = retry.error;
            data = retry.data;
          }
          if (error) {
            return supabase
              .from('orders')
              .update({
                preservation_stage: stage,
                custom_details: updatedDetails,
                updated_at: new Date().toISOString()
              })
              .or(`id.eq.${orderId},order_number.eq.${orderId}`);
          }
          return { data, error: null };
        },
        'update preservation stage'
      );
    }

    return updated;
  },

  updateCustomArtisanNotes(orderId: string, notes: string): Order {
    const orders = this.getOrders();
    const idx = orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
    if (idx === -1) throw new Error('Order not found');

    const order = orders[idx];
    const prevDetails = order.customDetails || {
      shape: 'Heirloom Keepsake Block',
      flowerSource: 'Fresh Flowers'
    };

    const updatedDetails: CustomPreservationDetails = {
      ...prevDetails,
      artisanNotes: notes
    };

    const updated: Order = {
      ...order,
      customDetails: updatedDetails,
      updatedAt: new Date().toISOString()
    };

    orders[idx] = updated;
    this.saveOrders(orders);

    if (isSupabaseConfigured) {
      safeDbExec(
        () =>
          supabase
            .from('orders')
            .update({
              custom_details: updatedDetails,
              updated_at: new Date().toISOString()
            })
            .or(`id.eq.${orderId},order_number.eq.${orderId}`),
        'update artisan notes'
      );
    }

    return updated;
  }
};
