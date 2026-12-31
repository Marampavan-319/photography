import type { PaginatedResult } from '../repositories';
import type { SharedStaffProfileDto } from './staff';

/**
 * Target endpoints for Admin Portal (not mounted until DB adds `photo_staff.role = 'admin'`
 * and `photography_private.has_staff_role('admin')`):
 * - GET    /api/v1/admin/me
 * - PATCH  /api/v1/admin/me
 * - GET    /api/v1/admin/dashboard
 * - GET    /api/v1/admin/customers
 * - GET    /api/v1/admin/customers/:id
 * - PATCH  /api/v1/admin/customers/:id/status
 * - GET    /api/v1/admin/manufacturers
 * - GET    /api/v1/admin/manufacturers/:id
 * - POST   /api/v1/admin/manufacturers
 * - PATCH  /api/v1/admin/manufacturers/:id/status
 * - GET    /api/v1/admin/ambassadors
 * - GET    /api/v1/admin/ambassadors/:id
 * - POST   /api/v1/admin/ambassadors
 * - PATCH  /api/v1/admin/ambassadors/:id/status
 * - PATCH  /api/v1/admin/ambassadors/:id/college
 * - POST   /api/v1/admin/ambassador-applications/:id/review
 * - GET    /api/v1/admin/orders
 * - GET    /api/v1/admin/orders/:id
 * - PATCH  /api/v1/admin/orders/:id/assign
 * - POST   /api/v1/admin/orders/:id/advance
 * - POST   /api/v1/admin/orders/:id/revert
 * - POST   /api/v1/admin/orders/:id/photos/signed-urls
 * - POST   /api/v1/admin/orders/:id/payment/confirm
 * - POST   /api/v1/admin/orders/:id/payment/refund
 * - GET    /api/v1/admin/payments
 * - GET    /api/v1/admin/payouts
 * - POST   /api/v1/admin/payouts/:id/pay
 * - PUT    /api/v1/admin/catalogue/products/:id
 * - PUT    /api/v1/admin/catalogue/combos/:slug
 * - GET    /api/v1/admin/stock
 * - GET    /api/v1/admin/stock/history
 * - GET    /api/v1/admin/posts
 * - POST   /api/v1/admin/posts
 * - GET    /api/v1/admin/histories
 */

export interface AdminProfileDto extends SharedStaffProfileDto {
  role: 'admin';
  address: string;
}

export interface UpdateAdminProfileBodyDto {
  name?: string;
  phone?: string;
  address?: string;
  avatarUrl?: string;
}

export type AdminHistoryCategory =
  | 'Customers'
  | 'Ambassadors'
  | 'Manufacturers'
  | 'Orders'
  | 'Payments'
  | 'Admin'
  | 'Posts';

export interface AdminActivityDto {
  id: string;
  category: AdminHistoryCategory;
  actor: string;
  actorId: string | null;
  portal: string;
  action: string;
  recordId: string;
  details: string;
  createdAt: string;
}

export interface AdminDashboardSummaryDto {
  customers: number;
  orders: number;
  products: number;
  combos: number;
  ambassadors: number;
  pendingApplications: number;
  manufacturers: number;
  confirmedRevenue: number;
  pendingCustomerPayments: number;
  pendingAmbassadorPayouts: number;
  deliveredOrders: number;
  stockUnits: number;
  stockMovements: number;
  recentActivity: AdminActivityDto[];
}

export interface UpdateAccountStatusBodyDto {
  active: boolean;
}

export interface AdminCustomerSummaryDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  active: boolean;
  orderCount: number;
  totalSpent: number;
  createdAt: string;
}

export interface AdminManufacturerSummaryDto {
  userId: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  activeOrders: number;
  completedOrders: number;
  createdAt: string;
}

export interface CreateManufacturerBodyDto {
  name: string;
  email: string;
  phone?: string;
}

export interface AdminAmbassadorSummaryDto {
  userId: string;
  applicationId: string | null;
  name: string;
  email: string;
  phone: string;
  college: string;
  pincode: string;
  referralCode: string;
  active: boolean;
  createdAt: string;
}

export interface CreateAmbassadorBodyDto {
  name: string;
  email: string;
  phone?: string;
  college: string;
}

export interface ReviewApplicationBodyDto {
  decision: 'Approved' | 'Rejected';
  notes?: string;
}

export interface AssignAmbassadorCollegeBodyDto {
  college: string;
}

export interface AssignOrderManufacturerBodyDto {
  manufacturerId: string;
}

export interface AdminOrderStageTransitionBodyDto {
  expectedStage: number;
  reason?: string;
}

export interface RecordPaymentStatusBodyDto {
  action: 'confirm' | 'refund';
}

export interface AdminPayoutDto {
  id: string;
  ambassadorId: string;
  ambassadorName: string;
  referralCode: string;
  amount: number;
  status: 'Requested' | 'Paid' | 'Rejected';
  transactionReference: string | null;
  requestedAt: string;
  processedAt: string | null;
}

export interface SettlePayoutBodyDto {
  transactionReference: string;
}

export interface CreateAdminPostBodyDto {
  postType: 'gallery' | 'text';
  title?: string;
  caption?: string;
  college: string;
  images: Array<{
    id: string;
    title: string;
    url: string;
    source?: string;
  }>;
}

export interface AdminPostDto extends CreateAdminPostBodyDto {
  id: string;
  status: 'Published' | 'Draft';
  ambassadorIds: string[];
  ambassadorNames: string[];
  createdBy: string;
  createdAt: string;
  publishedAt: string | null;
}

export type AdminCustomersPageDto = PaginatedResult<AdminCustomerSummaryDto>;
export type AdminManufacturersPageDto = PaginatedResult<AdminManufacturerSummaryDto>;
export type AdminAmbassadorsPageDto = PaginatedResult<AdminAmbassadorSummaryDto>;
export type AdminPayoutsPageDto = PaginatedResult<AdminPayoutDto>;
export type AdminPostsPageDto = PaginatedResult<AdminPostDto>;
export type AdminHistoriesPageDto = PaginatedResult<AdminActivityDto>;

export interface AdminCustomerDetailDto extends AdminCustomerSummaryDto {
  confirmedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  refundedOrders: number;
}

export interface AdminCommissionOrderRowDto {
  orderId: string;
  orderNumber: string;
  orderTotal: number;
  orderStageIndex: number;
  orderStageLabel: string;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  commission: number;
  commissionStatus: 'Pending' | 'Earned' | 'Reversed';
  createdAt: string;
}

export interface AdminAmbassadorCommissionSummaryDto {
  commissionRate: number;
  totalCommission: number;
  pendingCommission: number;
  earnedCommission: number;
  paidCommission: number;
  requestedCommission: number;
  availableBalance: number;
  rows: AdminCommissionOrderRowDto[];
  payouts: AdminPayoutDto[];
}

export interface AdminAmbassadorDetailDto extends AdminAmbassadorSummaryDto {
  social: string;
  experience: string;
  bio: string;
  tier: string;
  totalReferrals: number;
  commissionSummary: AdminAmbassadorCommissionSummaryDto;
}

export interface AdminManufacturerDetailDto extends AdminManufacturerSummaryDto {
  city: string;
  avatarUrl: string;
  attributedStockMovements: number;
  attributedActivityEntries: number;
}

export interface AdminOrderSummaryDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  manufacturerId: string | null;
  manufacturerName: string | null;
  itemNames: string[];
  subtotal: number;
  gst: number;
  total: number;
  stageIndex: number;
  stageLabel: string;
  paymentMethod: string;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  paymentConfirmedAt: string | null;
  referralCode: string | null;
  uploadedPhotoCount: number;
  driveLinkCount: number;
  createdAt: string;
}

export interface AdminOrderDetailDto extends AdminOrderSummaryDto {
  deliveryAddress: string;
  deliveryNotes: string;
  items: Array<{
    id: string;
    productId: string;
    name: string;
    category: string;
    qty: number;
    price: number;
    options: Record<string, string>;
    monogram: string | null;
    isCombo: boolean;
    comboSlug: string | null;
    comboOptionId: string | null;
    googleDriveLink: string | null;
    photoPaths: string[];
  }>;
  history: Array<{
    id: string;
    stageIndex: number;
    stageLabel: string;
    changedAt: string;
    reason: string | null;
    actorRole: string | null;
    changedBy: string | null;
  }>;
}

export interface AdminPaymentOverviewDto {
  confirmedRevenue: number;
  pendingIncomingCount: number;
  pendingPayoutCount: number;
  orders: AdminOrderSummaryDto[];
  payouts: AdminPayoutDto[];
}

export interface AdminCatalogueProductUpdateDto {
  name: string;
  price: number;
  availability: string;
  description: string;
  priceOnRequest?: boolean;
  priceLabel?: string;
}

export interface AdminCatalogueComboUpdateDto {
  name: string;
  tagline: string;
  options: Array<{
    id: string;
    tierLabel: string;
    comboTitle: string;
    price: number;
    priceOnRequest?: boolean;
  }>;
}

export interface AdminPostNotificationTargetDto {
  id: string;
  postId: string;
  ambassadorId: string;
  college: string;
  read: boolean;
  readAt: string | null;
}

export type AdminReviewModerationDecision = 'publish' | 'reject';

export interface AdminPendingReviewDto {
  id: string;
  productId: string;
  author: string;
  rating: number;
  comment: string;
  published: boolean;
  createdAt: string;
}

export interface AdminReviewModerationResultDto {
  reviewId: string;
  decision: AdminReviewModerationDecision;
  published: boolean;
  moderatedBy: string;
  moderatedAt: string;
  reason: string | null;
}

export interface AdminNotificationDto {
  id: string;
  title: string;
  message: string;
  category: AdminHistoryCategory;
  referenceId: string | null;
  createdBy: string;
  createdAt: string;
}

export interface CreateAdminNotificationBodyDto {
  title: string;
  message: string;
  category?: AdminHistoryCategory;
  referenceId?: string;
}

export type AdminOrdersPageDto = PaginatedResult<AdminOrderSummaryDto>;
export type AdminPendingReviewsPageDto = PaginatedResult<AdminPendingReviewDto>;
export type AdminNotificationsPageDto = PaginatedResult<AdminNotificationDto>;
