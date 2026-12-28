import type { PaginatedResult } from '../repositories';
import type { SharedStaffProfileDto } from './staff';

/**
 * Target endpoints for Manufacturer Portal (not mounted until DB adds `photo_staff.role`
 * and `photo_orders.manufacturer_id`):
 * - GET    /api/v1/manufacturer/me
 * - GET    /api/v1/manufacturer/dashboard
 * - GET    /api/v1/manufacturer/orders
 * - GET    /api/v1/manufacturer/orders/:id
 * - POST   /api/v1/manufacturer/orders/:id/photos/signed-urls
 * - POST   /api/v1/manufacturer/orders/:id/advance
 * - POST   /api/v1/manufacturer/orders/:id/revert
 * - GET    /api/v1/manufacturer/catalogue
 * - PATCH  /api/v1/manufacturer/catalogue/:id/pause
 * - POST   /api/v1/manufacturer/catalogue/:id/stock
 * - GET    /api/v1/manufacturer/stock-history
 * - GET    /api/v1/manufacturer/support
 * - PATCH  /api/v1/manufacturer/support/:id
 */

export interface ManufacturerProfileDto extends SharedStaffProfileDto {
  role: 'manufacturer';
}

export interface ManufacturerDashboardSummaryDto {
  totalOrders: number;
  newOrders: number;
  processing: number;
  pendingQc: number;
  readyDispatch: number;
  inDelivery: number;
  completed: number;
}

export interface ManufacturerOrderSummaryDto {
  id: string;
  orderNumber: string;
  customerName: string;
  itemNames: string[];
  totalQty: number;
  total: number;
  stageIndex: number;
  stageLabel: string;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  referralCode: string | null;
  uploadedPhotoCount: number;
  driveLinkCount: number;
  createdAt: string;
}

export interface ManufacturerOrderItemDto {
  id: string;
  productId: string;
  name: string;
  category: string;
  qty: number;
  price: number;
  options: Record<string, string>;
  monogram: string | null;
  priceNote: string | null;
  isCombo: boolean;
  comboSlug: string | null;
  comboOptionId: string | null;
  submissionType: 'upload' | 'drive';
  googleDriveLink: string | null;
  photoPaths: string[];
}

export interface ManufacturerOrderHistoryDto {
  id: string;
  stageIndex: number;
  stageLabel: string;
  changedAt: string;
  reason: string | null;
  actorRole: string | null;
}

export interface ManufacturerOrderDetailDto extends ManufacturerOrderSummaryDto {
  manufacturerId: string;
  deliveryAddress: string;
  deliveryNotes: string;
  subtotal: number;
  gst: number;
  paymentMethod: string;
  paymentConfirmedAt: string | null;
  items: ManufacturerOrderItemDto[];
  history: ManufacturerOrderHistoryDto[];
}

export type ManufacturerOrdersPageDto = PaginatedResult<ManufacturerOrderSummaryDto>;

export interface AdvanceManufacturerOrderBodyDto {
  expectedStage: number;
}

export interface RevertManufacturerOrderBodyDto {
  expectedStage: number;
  reason: string;
}

export interface ManufacturerOrderPhotoSignedUrlsBodyDto {
  paths: string[];
}

export interface ManufacturerOrderPhotoSignedUrlsResultDto {
  orderId: string;
  expiresIn: number;
  expiresAt: string;
  urls: Record<
    string,
    {
      signedUrl: string | null;
      error?: string;
    }
  >;
}

export interface ToggleProductPauseBodyDto {
  paused: boolean;
  variantKey?: string;
}

export interface AdjustProductStockBodyDto {
  delta: number;
  reason: string;
  variantKey?: string;
}

export interface ManufacturerStockMovementDto {
  id: string;
  productId: string;
  variantKey: string | null;
  delta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  actor: string;
  createdAt: string;
}

export const SUPPORTED_MANUFACTURER_SUPPORT_STATUSES = ['Received', 'In Review'] as const;

export type ManufacturerSupportStatus = (typeof SUPPORTED_MANUFACTURER_SUPPORT_STATUSES)[number];

export interface ManufacturerSupportTicketDto {
  id: string;
  customerName: string;
  subject: string;
  message: string;
  status: ManufacturerSupportStatus;
  orderId: string | null;
  createdAt: string;
}

export interface UpdateSupportTicketStatusBodyDto {
  status: 'In Review';
}

export interface ManufacturerStageUpdateResultDto {
  orderId: string;
  fromStage: number;
  toStage: number;
  toLabel: string;
  direction: 'advance' | 'revert';
  reason?: string;
}
