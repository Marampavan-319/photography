/**
 * Repository layer boundary.
 * All Supabase PostgreSQL & Storage data access lives in dedicated repositories here.
 * Authenticated operations must receive a request-scoped Supabase client enforcing RLS.
 */
export { checkDatabaseConnectivity } from './health.repository';
export {
  getAmbassadorProfile,
  listAmbassadorReferrals,
  updateAmbassadorProfile,
  type AmbassadorProfileRecord,
  type AmbassadorProfileUpdateInput,
  type AmbassadorReferralRecord,
} from './ambassadors.repository';
export {
  createAmbassadorApplication,
  listMyAmbassadorApplications,
  type AmbassadorApplicationRecord,
  type AmbassadorApplicationStatus,
  type CreateApplicationInput,
} from './applications.repository';
export {
  fetchAccessContextRows,
  type AccessAmbassadorRow,
  type AccessContextRows,
  type AccessProfileRow,
  type AccessStaffRow,
} from './access.repository';
export {
  getPublishedCatalogueById,
  listPublicV2Inventory,
  listPublishedCatalogue,
  type CatalogueProductRecord,
  type PublicV2InventoryRecord,
} from './catalogue.repository';
export {
  AMBASSADOR_COMMISSION_RATE,
  calculateOrderCommission,
  computeAmbassadorCommissionSummary,
  extractAdminOrderAccessRecord,
  mapAdminActivityRow,
  mapAdminNotificationRow,
  mapAdminOrderDetail,
  mapAdminOrderSummary,
  mapAdminPayoutRow,
  mapAdminPendingReviewRow,
  type AdminAmbassadorPayoutBalance,
  type AdminAmbassadorsRepository,
  type AdminCatalogueRepository,
  type AdminCustomersRepository,
  type AdminGovernanceRepository,
  type AdminManufacturersRepository,
  type AdminNotificationsRepository,
  type AdminOrderAccessRecord,
  type AdminOrdersRepository,
  type AdminPayoutsRepository,
  type AdminPhotoStorageContract,
  type AdminProfileRepository,
  type AdminReviewsRepository,
  type RawCommissionSourceOrder,
  type VerifiedAdminIdentity,
} from './admin.repository';
export {
  getCustomerProfile,
  getCustomerState,
  mutateWishlistAtomic,
  updateCustomerPersonalDetailsRpc,
  updateCustomerProfile,
  updateCustomerStateDetailsAtomic,
  upsertCustomerState,
  type AtomicWishlistMutateResult,
  type CustomerProfileRecord,
  type CustomerProfileUpdateInput,
  type CustomerStateDetailsUpdateInput,
  type CustomerStateRecord,
} from './customer.repository';
export {
  filterAndMapAssignedOrderSummaries,
  mapAssignedOrderDetail,
  mapManufacturerOrderItems,
  mapManufacturerProfileRow,
  mapManufacturerStockHistoryRow,
  mapManufacturerSupportTicketRow,
  type ManufacturerInventoryMutationContract,
  type ManufacturerInventoryRepository,
  type ManufacturerOrderAccessRecord,
  type ManufacturerOrdersRepository,
  type ManufacturerPhotoStorageContract,
  type ManufacturerProductionRpcContract,
  type ManufacturerProfileRepository,
  type ManufacturerSupportMutationContract,
  type ManufacturerSupportRepository,
  type VerifiedManufacturerIdentity,
} from './manufacturer.repository';
export {
  buildTimestampedOperationKey,
  getSavedCart,
  mutateCartItemAtomic,
  removeCheckedOutCartLinesAtomic,
  upsertSavedCart,
  type AtomicCartMutateInput,
  type AtomicCartMutateResult,
  type AtomicCartRemoveLinesResult,
  type SavedCartRecord,
} from './cart.repository';
export {
  executeCustomerCheckout,
  getCustomerOrderById,
  getCustomerOrderHistory,
  listCustomerOrders,
} from './orders.repository';
export {
  listPublishedReviews,
  submitCustomerReview,
  type PublicReviewRecord,
  type PublishedReviewsPage,
  type SubmitReviewResult,
} from './reviews.repository';
export {
  createCustomerSupportTicket,
  listCustomerSupportTickets,
  type SupportTicketRecord,
} from './support.repository';
export {
  createSignedPhotoUrls,
  deletePhotoObjects,
  findAttachedOrderPhotoPaths,
  PHOTO_STORAGE_BUCKET,
  uploadPhotoObject,
  verifyPhotoObjectsExist,
  type SignedUrlItemResult,
} from './uploads.repository';

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
