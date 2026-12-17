/**
 * Repository layer boundary.
 * All Supabase PostgreSQL & Storage data access lives in dedicated repositories here.
 * Authenticated operations must receive a request-scoped Supabase client enforcing RLS.
 */
export { checkDatabaseConnectivity } from './health.repository';
export {
  getPublishedCatalogueById,
  listPublishedCatalogue,
  type CatalogueProductRecord,
} from './catalogue.repository';
export {
  getCustomerProfile,
  getCustomerState,
  upsertCustomerState,
  type CustomerProfileRecord,
  type CustomerStateRecord,
} from './customer.repository';
export {
  getSavedCart,
  upsertSavedCart,
  type SavedCartRecord,
} from './cart.repository';
export {
  getCustomerOrderById,
  getCustomerOrderHistory,
  listCustomerOrders,
} from './orders.repository';
export {
  createSignedPhotoUrls,
  PHOTO_STORAGE_BUCKET,
  uploadPhotoObject,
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
