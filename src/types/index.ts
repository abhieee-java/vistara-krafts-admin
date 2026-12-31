export type ProductCategory = 'keepsakes' | 'casting' | 'deep_pour' | 'pigments' | 'molds' | 'accessories';

export interface ProductVariant {
  id: string;
  label: string;
  desc?: string;
  price: number;
  regularPrice: number;
  stock: number;
  sku: string;
}

export interface ProductVarietyOption {
  id: string;
  label: string;
  hex?: string;
  accent?: string;
  icon?: string;
  desc?: string;
  priceDelta?: number;
  popular?: boolean;
}

export type ProductGender = 'all' | 'men' | 'women';

export interface Product {
  id: string;
  sku: string;
  name: string;
  shortName: string;
  subtitle: string;
  category: ProductCategory;
  subCategory?: string;
  badge?: string;
  price: number;
  regularPrice: number;
  ratio?: string;
  viscosity?: 'low' | 'medium' | 'high';
  cureTime?: string;
  rating: number;
  reviewsCount: number;
  inStock: boolean;
  stockQuantity: number;
  lowStockThreshold: number;
  isCustomizable: boolean;
  image: string;
  gallery: string[];
  variants: ProductVariant[];
  colors?: (string | ProductVarietyOption)[];
  shapes?: (string | ProductVarietyOption)[];
  sizes?: (string | ProductVarietyOption)[];
  gender?: ProductGender;
  genderAffinity?: 'neutral' | 'masculine' | 'feminine';
  description?: string;
  brand?: string;
  specs?: Record<string, any>;
  isActive?: boolean;
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus = 'pending_payment' | 'payment_failed' | 'new' | 'pending' | 'processing' | 'packed' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export type PaymentStatus = 'paid' | 'pending' | 'failed' | 'refunded';

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  variantId?: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  image?: string;
  customNote?: string;
  isCustomPreservation?: boolean;
  customDetails?: CustomPreservationDetails;
  personalization?: PersonalizationEntry[];
}

export interface PersonalizationEntry {
  fieldId: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'photo' | 'date' | 'weight';
  value: string;
  filePath?: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
}

export type PreservationStage =
  | 'Floral Awaiting Pickup'
  | 'Cryo-Silica Dehydration'
  | 'Botanical Prep & Color Lock'
  | 'Base Layer Optical Pour'
  | 'Deep Pour & Pressure Curing'
  | 'Diamond Milling & Lapping'
  | 'Ceramic Coating & QA Inspection'
  | 'Dispatched in Velvet Vault';

export interface CustomPreservationDetails {
  customId?: string;
  productType?: string;
  productName?: string;
  shape: string;
  size?: string;
  sizeDimensions?: string;
  dimensions?: string;
  occasion?: string;
  itemToPreserve?: string;
  flowerSource: string;
  metallic?: string;
  accent?: string;
  secondaryKeepsake?: string;
  engraving?: string;
  hasEngraving?: boolean;
  fontStyle?: string;
  eventDate?: string;
  weddingDate?: string;
  pickupSlot?: string;
  ledBase?: boolean;
  photoUrl?: string;
  photoName?: string;
  photoSizeKb?: number;
  itemPhotoUrl?: string;
  itemPhotoName?: string;
  itemPhotoSizeKb?: number;
  referencePhotoUrl?: string;
  referencePhotoName?: string;
  referencePhotoSizeKb?: number;
  preservationStage?: PreservationStage;
  stageHistory?: { stage: PreservationStage; timestamp: string; note?: string }[];
  artisanNotes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  shippingFee: number;
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: 'razorpay' | 'cod' | 'upi';
  shippingAddress: ShippingAddress;
  carrier?: 'DTDC Express' | 'Speed Post' | 'Delhivery' | string;
  trackingNumber?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  notes?: string;
  isCustomPreservation?: boolean;
  preservationStage?: PreservationStage;
  customDetails?: CustomPreservationDetails;
  createdAt: string;
  updatedAt: string;
  timeline: {
    status: OrderStatus;
    timestamp: string;
    note?: string;
  }[];
}

export interface StudioSpecField {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'photo' | 'date' | 'weight';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export interface StudioPiece {
  id: string;
  title: string;
  category: string;
  shortDescription: string;
  photos: string[];
  status: 'draft' | 'published';
  basePrice?: number;
  regularPrice?: number | null;
  badge?: string;
  priceLabel?: string;
  enableBulkDiscount?: boolean;
  specFields: StudioSpecField[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRequest {
  id: string;
  requestNumber: string;
  dbRowId?: string | number;
  requestType: 'piece' | 'general';
  pieceSnapshot: {
    id?: string;
    title?: string;
    category?: string;
    shortDescription?: string;
    photo?: string;
    basePrice?: number;
    priceLabel?: string;
    specFields?: StudioSpecField[];
  };
  configuredValues: Record<string, string>;
  customerName: string;
  customerEmail: string;
  phone: string;
  shippingAddress?: string;
  pincode?: string;
  notes: string;
  referencePhotos: string[];
  quotedPrice?: number | null;
  quoteNote?: string;
  orderId?: string | null;
  orderNumber?: string | null;
  status: 'new' | 'reviewed' | 'quoted' | 'booked' | 'archived';
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  registeredDate: string;
  lastLogin: string;
  totalOrders: number;
  totalSpent: number;
  status: 'active' | 'blocked';
  defaultAddress?: ShippingAddress;
  provider?: string;
  last_sign_in_at?: string;
  created_at?: string;
  memberTier?: string;
  avatarUrl?: string;
}

export interface InventoryMovement {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  sku: string;
  change: number; // positive or negative
  newStock: number;
  reason: 'Manual Restock' | 'Order Deduction' | 'Damaged / Spoilage' | 'Correction' | 'Return Restock';
  performedBy: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  expiryDate: string;
  usageCount: number;
  usageLimit: number;
  isActive: boolean;
  showInStorefront?: boolean;
}

export interface OwnerSession {
  id: string;
  loginTime: string;
  ipAddress: string;
  userAgent: string;
  status: 'active' | 'expired';
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  target: string;
  details: string;
}

export interface SystemServiceStatus {
  name: string;
  service: 'supabase-db' | 'supabase-storage' | 'razorpay' | 'webhooks';
  status: 'mock' | 'connected' | 'disconnected' | 'error';
  latencyMs: number;
  details: string;
}

export interface StoreSettings {
  storeName: string;
  brandTagline: string;
  instagramHandle: string;
  contactEmail: string;
  contactPhone: string;
  currency: string;
  freeShippingThreshold: number;
  defaultCourier: string;
  announcementBarText: string;
  announcementBarActive: boolean;
  lowStockAlertThreshold: number;
  enableFloralTransformationSection?: boolean;
  supportEmail?: string;
  supportPhone?: string;
  updated_at?: string;
}

export type DpdpTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface DpdpTicket {
  id?: string;
  ticketId: string;
  requestType: string;
  fullName: string;
  email: string;
  mobile?: string;
  orderId?: string;
  details: string;
  status: DpdpTicketStatus | string;
  slaDeadline?: string;
  resolutionNotes?: string;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type AccountDeletionStatus = 'pending_deletion' | 'restored' | 'completed' | 'failed';
export type DeletionSupportContactStatus = 'pending_outreach' | 'contacted' | 'no_response' | 'resolved';

export interface AccountDeletionRequest {
  id: string;
  userId?: string | null;
  email: string;
  fullName: string;
  phone: string;
  status: AccountDeletionStatus;
  requestedAt: string;
  scheduledDeletionAt: string;
  restoredAt?: string | null;
  completedAt?: string | null;
  supportContactStatus: DeletionSupportContactStatus;
  supportNotes: string;
  grievanceTicketId: string;
  retryCount: number;
  lastError?: string | null;
  remainingDays: number;
  serverNow?: string;
}
