export type CategoryName =
  | "Albums"
  | "Frames"
  | "Calendars"
  | "Polaroids"
  | "Journal Books";

export interface ProductOptionGroup {
  label: string;
  choices: string[];
}

export interface ProductSizeOption {
  label: string;
  price: number;
  img?: string;
  variantName?: string;
  description?: string;
  specs?: string[];
  priceOnRequest?: boolean;
  priceLabel?: string;
}

export interface Product {
  id: string;
  name: string;
  category: CategoryName;
  price: number;
  priceOnRequest?: boolean;
  priceLabel?: string;
  img: string;
  gallery: string[];
  description: string;
  includedItems?: string[];
  catalogueNote?: string;
  availability: "In Stock" | "Made to Order" | "Limited Stock";
  bestseller?: boolean;
  featured?: boolean;
  dimensionsLabel: string;
  materialLabel: string;
  sizeOptions: ProductSizeOption[];
  photoCountPrices?: Record<string, Record<string, number>>;
  optionGroups: ProductOptionGroup[];
  allowMonogram?: boolean;
  monogramLabel?: string;
  monogramPlaceholder?: string;
}

export interface UploadedCustomerPhoto {
  backendPath?: string;
  dataUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export interface UploadedPhotoGroup {
  groupId: string;
  groupLabel: string;
  requiredCount: number;
  minRequiredCount?: number;
  photos: UploadedCustomerPhoto[];
  submissionType?: "upload" | "drive";
  googleDriveLink?: string;
}

export interface ComboPhotoRequirement {
  id: string;
  label: string;
  hint: string;
  requiredCount: number;
  minRequiredCount?: number;
  kind: "frame" | "polaroid" | "calendar" | "album" | "journal";
}

export interface ComboIncludedItem {
  qty: string;
  name: string;
  size?: string;
}

export interface ComboUpgradeOption {
  label: string;
  extraPrice: number;
}

export interface ComboOption {
  id: string;
  tierLabel: string;
  comboTitle: string;
  /** Edition-specific catalogue description. */
  description?: string;
  img: string;
  /** Additional images for this specific combo option; falls back to img when empty. */
  gallery?: string[];
  includedItems: ComboIncludedItem[];
  price: number;
  priceOnRequest?: boolean;
  priceSubtitle?: string;
  extraNote?: string;
  upgradeOption?: ComboUpgradeOption;
  photoRequirements: ComboPhotoRequirement[];
  albumNote?: string;
}

export interface ComboCollection {
  slug: string;
  name: string;
  tagline: string;
  coverImg: string;
  options: ComboOption[];
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  name: string;
  category: CategoryName | "Combo Collection";
  price: number;
  qty: number;
  img: string;
  meta: string;
  options: Record<string, string>;
  monogram?: string;
  uploadedPhoto?: UploadedCustomerPhoto;
  uploadedPhotos?: UploadedPhotoGroup[];
  googleDriveLink?: string;
  isCombo?: boolean;
  comboSlug?: string;
  comboOptionId?: string;
  priceNote?: string;
}

export type AccountStatus = "Active" | "Inactive";

export type CustomerGender = "Male" | "Female" | "Other" | "Prefer not to say";

export interface CustomerProfile {
  firstName?: string;
  lastName?: string;
  gender?: CustomerGender | null;
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  avatarUrl?: string;
  status?: AccountStatus;
  registeredAt?: string;
  referredBy?: string;
}

export interface AmbassadorProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  college?: string;
  pincode?: string;
  social: string;
  bio: string;
  referralCode: string;
  tier: string;
  avatarUrl?: string;
  status: AccountStatus;
  registeredAt: string;
  referredCustomersCount: number;
  referredOrdersCount: number;
  totalCommissionEarned: number;
}

export type ApplicationStatus =
  | "Not Applied"
  | "Pending"
  | "Approved"
  | "Rejected";

export interface AmbassadorApplication {
  id: string;
  customerId: string;
  fullName: string;
  email: string;
  phone: string;
  college?: string;
  pincode?: string;
  isCustomCollege?: boolean;
  avatarUrl?: string;
  socialLinks: string;
  reason: string;
  experience?: string;
  status: Exclude<ApplicationStatus, "Not Applied">;
  submittedAt: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface CustomerNotification {
  id: string;
  recipientEmail: string;
  title: string;
  message: string;
  type: "approved" | "rejected" | "info";
  createdAt: string;
  read: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  isDefault: boolean;
}

export type OrderStage =
  | "Order Placed"
  | "Order Confirmed"
  | "Manufacturer Processing"
  | "Production"
  | "Quality Check"
  | "Packaging"
  | "Dispatch"
  | "Delivery"
  | "Delivered";

export interface OrderItemSummary {
  productId: string;
  name: string;
  category: CategoryName | "Combo Collection";
  img: string;
  qty: number;
  price: number;
  meta: string;
  options?: Record<string, string>;
  monogram?: string;
  isCombo?: boolean;
  comboSlug?: string;
  comboOptionId?: string;
  uploadedPhoto?: UploadedCustomerPhoto;
  uploadedPhotos?: UploadedPhotoGroup[];
  googleDriveLink?: string;
  priceNote?: string;
}

export interface OrderStageEvent {
  kind: "placed" | "recorded" | "advance" | "revert";
  fromStage?: number;
  toStage: number;
  at: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerId?: string;
  manufacturerId?: string;
  customerEmail?: string;
  customerName?: string;
  date: string;
  createdAt?: string;
  lifecycleStatus?: "Cancelled" | "Returned";
  photoRetentionDueAt?: string;
  photoRetentionExpiredAt?: string;
  photoRetentionCount?: number;
  status: OrderStage;
  stageIndex: number; // 0 to 8
  stageHistory?: Record<number, string>;
  stageEvents?: OrderStageEvent[];
  items: OrderItemSummary[];
  subtotal: number;
  gst: number;
  total: number;
  paymentMethod: string;
  deliveryAddress: string;
  deliveryNotes?: string;
  estimatedDispatch: string;
  referralCode?: string;
  paymentStatus?: "Pending" | "Confirmed" | "Failed" | "Refunded";
  paymentConfirmedAt?: string;
  paymentStatusUpdatedAt?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  author: string;
  city?: string;
  rating: number;
  comment: string;
  date: string;
  verified: boolean;
}

export interface SupportTicket {
  id: string;
  name: string;
  email: string;
  subject: string;
  orderId?: string;
  message: string;
  createdAt: string;
  status: "Received" | "In Review" | "Resolved";
}
