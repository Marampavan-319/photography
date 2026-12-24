import { ORDER_STAGES, getProductById } from "@/data/catalogue";
import { ApiClientError, apiClient } from "@/lib/apiClient";
import type {
  AmbassadorApplication,
  CategoryName,
  CustomerNotification,
  CustomerOrder,
  Product,
  ProductReview,
  SupportTicket,
} from "@/types/store";

const VALID_ORDER_CATEGORIES = new Set<string>([
  "Albums",
  "Frames",
  "Calendars",
  "Polaroids",
  "Mini Albums",
  "Journal Books",
  "Combo Collection",
]);

function normalizeOrderCategory(
  raw: string | null
): CategoryName | "Combo Collection" {
  if (raw && VALID_ORDER_CATEGORIES.has(raw)) {
    return raw as CategoryName | "Combo Collection";
  }
  return "Albums";
}

interface ServerOrderItem {
  id: string;
  productId: string | null;
  name: string | null;
  category: string | null;
  img: string | null;
  qty: number;
  price: number;
  options: Record<string, unknown>;
  photoPath: string | null;
}

interface ServerOrderSummary {
  id: string;
  requestId: string | null;
  stage: string | null;
  subtotal: number;
  gst: number;
  total: number;
  paymentMethod: string | null;
  createdAt: string | null;
  items?: ServerOrderItem[];
}

function mapStageToIndex(stageLabel: string | null): number {
  if (!stageLabel) return 0;
  const idx = ORDER_STAGES.findIndex(
    (s) => s.toLowerCase() === stageLabel.trim().toLowerCase()
  );
  if (idx >= 0) return idx;
  if (stageLabel.trim().toLowerCase() === "delivered") {
    return ORDER_STAGES.length - 1;
  }
  return 0;
}

interface ServerV2OrderSummary {
  id: string;
  orderNumber: string;
  requestId: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes: string;
  stageIndex: number;
  stage: string;
  paymentStatus: "Pending" | "Confirmed" | "Failed" | "Refunded";
  subtotal: number;
  gst: number;
  total: number;
  items: Array<{
    productId: string | null;
    sku: string | null;
    name: string | null;
    qty: number;
    price: number;
    photos: string[];
    googleDriveLink: string | null;
    monogram: string | null;
    raw: Record<string, unknown>;
  }>;
  stageHistory: Record<string, string>;
}

function mapServerV2OrderToCustomerOrder(
  o: ServerV2OrderSummary,
  customerEmail: string,
  customerName: string,
  customerId: string
): CustomerOrder {
  const stageIndex =
    typeof o.stageIndex === "number" && Number.isFinite(o.stageIndex)
      ? Math.max(0, Math.min(ORDER_STAGES.length - 1, o.stageIndex))
      : mapStageToIndex(o.stage);
  const createdDate = o.createdAt
    ? new Date(o.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return {
    id: o.id,
    orderNumber: o.orderNumber || `MP-${o.id.slice(0, 8).toUpperCase()}`,
    customerId,
    customerEmail: o.customerEmail || customerEmail,
    customerName: o.customerName || customerName,
    date: createdDate,
    status: ORDER_STAGES[stageIndex] ?? ORDER_STAGES[0],
    stageIndex,
    items: (o.items ?? []).map((item) => {
      const raw = item.raw ?? {};
      const cleanOptions: Record<string, string> = {};
      if (item.monogram) cleanOptions.Monogram = item.monogram;
      if (item.sku) cleanOptions.SKU = item.sku;
      return {
        productId: item.productId || item.sku || "",
        name: item.name || (typeof raw.name === "string" ? raw.name : "Keepsake Item"),
        category: normalizeOrderCategory(
          typeof raw.category === "string" ? raw.category : null
        ),
        qty: Math.max(1, Number(item.qty) || 1),
        price: Number(item.price) || 0,
        meta: Object.values(cleanOptions).join(" · "),
        options: cleanOptions,
        img: typeof raw.img === "string" && raw.img ? raw.img : "/images/cat_photo_albums.jpg",
        ...(item.photos?.[0] ? { photoPath: item.photos[0] } : {}),
        uploadedPhoto: item.photos?.[0]
          ? {
              dataUrl: "",
              fileName: item.photos[0].split("/").pop() || "photo",
              fileSize: 0,
              mimeType: "image/jpeg",
              storagePath: item.photos[0],
            }
          : undefined,
        googleDriveLink: item.googleDriveLink ?? undefined,
      };
    }),
    subtotal: Number(o.subtotal) || 0,
    gst: Number(o.gst) || 0,
    total: Number(o.total) || 0,
    paymentMethod: "Online",
    paymentStatus: o.paymentStatus,
    deliveryAddress: o.deliveryAddress || "",
    deliveryNotes: o.deliveryNotes || "",
    estimatedDispatch: "4-5 business days",
  };
}

export async function checkoutV2OrderOnApi(params: {
  requestId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes?: string;
  customerId: string;
  lines: Array<{
    sku: string;
    qty: number;
    photos: string[];
    googleDriveLink?: string;
    monogram?: string;
  }>;
}): Promise<CustomerOrder> {
  const res = await apiClient.post<{ order: ServerV2OrderSummary }>("/orders/v2/checkout", {
    requestId: params.requestId,
    customerName: params.customerName.trim(),
    customerPhone: params.customerPhone.trim(),
    deliveryAddress: params.deliveryAddress.trim(),
    deliveryNotes: (params.deliveryNotes ?? "").trim(),
    lines: params.lines,
  });

  return mapServerV2OrderToCustomerOrder(
    res.order,
    params.customerEmail,
    params.customerName,
    params.customerId
  );
}

export async function fetchCustomerOrdersFromApi(
  customerEmail: string,
  customerName: string,
  customerId: string
): Promise<CustomerOrder[]> {
  const [v2Result, v1Result] = await Promise.allSettled([
    apiClient.get<{ items: ServerV2OrderSummary[] }>("/orders/v2", {
      query: { page: 1, limit: 50 },
    }),
    apiClient.get<{ items: ServerOrderSummary[] }>("/orders", {
      query: { page: 1, limit: 50 },
    }),
  ]);

  if (v2Result.status === "rejected" && v1Result.status === "rejected") {
    throw v2Result.reason;
  }

  const combined: Array<{ sortTs: number; order: CustomerOrder }> = [];
  const seenIds = new Set<string>();

  if (v2Result.status === "fulfilled" && Array.isArray(v2Result.value?.items)) {
    for (const row of v2Result.value.items) {
      seenIds.add(row.id);
      combined.push({
        sortTs: row.createdAt ? Date.parse(row.createdAt) || 0 : 0,
        order: mapServerV2OrderToCustomerOrder(row, customerEmail, customerName, customerId),
      });
    }
  }

  if (v1Result.status === "fulfilled" && Array.isArray(v1Result.value?.items)) {
    for (const row of v1Result.value.items) {
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
      const stageIndex = mapStageToIndex(row.stage);
      const createdDate = row.createdAt
        ? new Date(row.createdAt).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : "";
      combined.push({
        sortTs: row.createdAt ? Date.parse(row.createdAt) || 0 : 0,
        order: {
          id: row.id,
          orderNumber: row.requestId
            ? `MP-${row.requestId.slice(0, 8).toUpperCase()}`
            : row.id.slice(0, 8).toUpperCase(),
          customerId,
          customerEmail,
          customerName,
          date: createdDate,
          status: ORDER_STAGES[stageIndex] ?? ORDER_STAGES[0],
          stageIndex,
          items: (row.items ?? []).map((item) => {
            const cleanOptions: Record<string, string> = {};
            for (const [k, v] of Object.entries(item.options ?? {})) {
              if (typeof v === "string") cleanOptions[k] = v;
            }
            return {
              productId: item.productId || "",
              name: item.name || "Keepsake Item",
              category: normalizeOrderCategory(item.category),
              img: item.img || "/images/cat_photo_albums.jpg",
              qty: item.qty,
              price: item.price,
              meta: Object.values(cleanOptions).join(" · "),
              options: cleanOptions,
              ...(item.photoPath ? { photoPath: item.photoPath } : {}),
            };
          }),
          subtotal: row.subtotal,
          gst: row.gst,
          total: row.total,
          paymentMethod: row.paymentMethod || "UPI",
          deliveryAddress: "",
          estimatedDispatch: "4–5 business days · Insured Courier",
        },
      });
    }
  }

  return combined.sort((a, b) => b.sortTs - a.sortTs).map((entry) => entry.order);
}

export async function fetchPublishedReviewsFromApi(): Promise<ProductReview[]> {
  const res = await apiClient.get<{
    items: Array<{
      id: string;
      productId: string;
      author: string;
      rating: number;
      comment: string;
      createdAt: string;
    }>;
  }>("/reviews", { accessToken: null, query: { page: 1, limit: 50 } });
  const rows = Array.isArray(res?.items) ? res.items : [];
  return rows.map((r) => ({
    id: r.id,
    productId: r.productId,
    productName: getProductById(r.productId)?.name || r.productId,
    author: r.author || "Customer",
    city: "India",
    rating: r.rating,
    comment: r.comment,
    date: r.createdAt
      ? new Date(r.createdAt).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "",
    verified: true,
  }));
}

export async function submitCustomerReviewOnApi(input: {
  productId: string;
  rating: number;
  comment: string;
}): Promise<void> {
  await apiClient.post("/reviews", {
    productId: input.productId,
    rating: input.rating,
    comment: input.comment.trim(),
  });
}

export async function fetchSupportTicketsFromApi(
  customerName: string,
  customerEmail: string
): Promise<SupportTicket[]> {
  const res = await apiClient.get<{
    items: Array<{
      id: string;
      subject: string;
      message: string;
      status: "Received" | "In Review";
      createdAt: string;
    }>;
  }>("/support", { query: { page: 1, limit: 50 } });
  const rows = Array.isArray(res?.items) ? res.items : [];
  return rows.map((t) => ({
    id: t.id,
    name: customerName,
    email: customerEmail,
    subject: t.subject,
    message: t.message,
    status: t.status,
    createdAt: t.createdAt
      ? new Date(t.createdAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "",
  }));
}

export async function createSupportTicketOnApi(input: {
  subject: string;
  message: string;
}): Promise<{ id: string; subject: string; message: string; status: "Received" | "In Review"; createdAt: string }> {
  const res = await apiClient.post<{
    ticket: {
      id: string;
      subject: string;
      message: string;
      status: "Received" | "In Review";
      createdAt: string;
    };
  }>("/support", {
    subject: input.subject.trim(),
    message: input.message.trim(),
  });
  return res.ticket;
}

export async function fetchMyApplicationsFromApi(
  email: string
): Promise<AmbassadorApplication[]> {
  const res = await apiClient.get<{
    history: Array<{
      id: string;
      customerId: string;
      fullName: string;
      phone: string;
      social: string;
      reason: string;
      experience: string;
      status: "Pending" | "Approved" | "Rejected";
      createdAt: string;
      reviewedAt: string | null;
      reviewNotes: string | null;
    }>;
  }>("/ambassador-applications/me");
  const rows = Array.isArray(res?.history) ? res.history : [];
  return rows.map((a) => ({
    id: a.id,
    customerId: a.customerId,
    fullName: a.fullName,
    email,
    phone: a.phone,
    socialLinks: a.social,
    reason: a.reason,
    experience: a.experience || undefined,
    status: a.status,
    submittedAt: a.createdAt,
    reviewedAt: a.reviewedAt || undefined,
    reviewNotes: a.reviewNotes || undefined,
  }));
}

export async function submitAmbassadorApplicationOnApi(input: {
  fullName: string;
  phone: string;
  socialLinks: string;
  reason: string;
  experience?: string;
  college?: string;
  pincode?: string;
}) {
  return apiClient.post<{
    application: {
      id: string;
      customerId: string;
      fullName: string;
      phone: string;
      social: string;
      reason: string;
      experience: string;
      college: string | null;
      pincode: string | null;
      status: "Pending" | "Approved" | "Rejected";
      createdAt: string;
    };
  }>("/ambassador-applications", {
    full_name: input.fullName.trim(),
    phone: input.phone.trim(),
    social: input.socialLinks.trim(),
    reason: input.reason.trim(),
    ...(input.experience?.trim() ? { experience: input.experience.trim() } : {}),
    ...(input.college?.trim() ? { college: input.college.trim() } : {}),
    ...(input.pincode?.trim() ? { pincode: input.pincode.trim() } : {}),
  });
}

export async function fetchCustomerNotificationsFromApi(
  recipientEmail: string
): Promise<CustomerNotification[]> {
  const res = await apiClient.get<{
    items: Array<{
      id: string;
      type: "approved" | "rejected";
      title: string;
      message: string;
      applicationId: string;
      createdAt: string;
    }>;
  }>("/notifications");
  const rows = Array.isArray(res?.items) ? res.items : [];
  return rows.map((n) => ({
    id: n.id,
    recipientEmail,
    type: n.type,
    title: n.title,
    message: n.message,
    applicationId: n.applicationId,
    createdAt: n.createdAt,
    read: false,
  }));
}

export async function checkoutSinglePhotoOrderOnApi(params: {
  requestId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes?: string;
  referralCode?: string;
  customerId: string;
  items: Array<{
    productId: string;
    qty: number;
    photoPath: string;
    options: Record<string, string>;
  }>;
}): Promise<CustomerOrder> {
  const res = await apiClient.post<{
    order: {
      id: string;
      requestId: string | null;
      stage: string | null;
      subtotal: number;
      gst: number;
      total: number;
      paymentMethod: string | null;
      deliveryAddress: string | null;
      deliveryNotes: string | null;
      createdAt: string | null;
      items: Array<{
        id: string;
        productId: string | null;
        snapshot: Record<string, unknown> | null;
        qty: number;
        price: number;
        options: Record<string, unknown>;
        photoPath: string | null;
      }>;
    };
  }>("/orders/checkout", {
    requestId: params.requestId,
    customerName: params.customerName.trim(),
    customerPhone: params.customerPhone.trim(),
    deliveryAddress: params.deliveryAddress.trim(),
    deliveryNotes: (params.deliveryNotes ?? "").trim(),
    ...(params.referralCode?.trim() ? { referralCode: params.referralCode.trim() } : {}),
    items: params.items,
  });

  const o = res.order;
  const stageIndex = mapStageToIndex(o.stage);
  const createdDate = o.createdAt
    ? new Date(o.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return {
    id: o.id,
    orderNumber: o.requestId
      ? `MP-${o.requestId.slice(0, 8).toUpperCase()}`
      : o.id.slice(0, 8).toUpperCase(),
    customerId: params.customerId,
    customerEmail: params.customerEmail,
    customerName: params.customerName,
    date: createdDate,
    status: ORDER_STAGES[stageIndex] ?? ORDER_STAGES[0],
    stageIndex,
    items: (o.items ?? []).map((item) => {
      const snap = item.snapshot ?? {};
      const cleanOptions: Record<string, string> = {};
      for (const [k, v] of Object.entries(item.options ?? {})) {
        if (typeof v === "string") cleanOptions[k] = v;
      }
      return {
        productId: item.productId || "",
        name: typeof snap.name === "string" ? snap.name : "Keepsake Item",
        category: normalizeOrderCategory(
          typeof snap.category === "string" ? snap.category : null
        ),
        img:
          typeof snap.img === "string" ? snap.img : "/images/cat_photo_albums.jpg",
        qty: item.qty,
        price: item.price,
        meta: Object.values(cleanOptions).join(" · "),
        options: cleanOptions,
        ...(item.photoPath ? { photoPath: item.photoPath } : {}),
      };
    }),
    subtotal: o.subtotal,
    gst: o.gst,
    total: o.total,
    paymentMethod: o.paymentMethod || "Demo (no payment collected)",
    deliveryAddress: o.deliveryAddress || params.deliveryAddress,
    deliveryNotes: o.deliveryNotes || undefined,
    estimatedDispatch: "4–5 business days · Insured Courier",
  };
}

export interface ServerCatalogueRecord {
  id: string;
  details: Record<string, unknown>;
  price: number;
  stock: number;
  paused: boolean;
}

export function mapServerCatalogueRecordToProduct(
  record: ServerCatalogueRecord
): Product {
  const d = record.details ?? {};
  const rawGallery = d.gallery;
  const gallery = Array.isArray(rawGallery)
    ? rawGallery.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : typeof rawGallery === "string"
      ? rawGallery.split(/\s+/).filter(Boolean)
      : [];
  const img =
    typeof d.img === "string" && d.img.trim().length > 0
      ? d.img
      : gallery[0] || "/images/cat_photo_albums.jpg";
  const rawCategory = typeof d.category === "string" ? d.category : "Albums";
  const mappedCategory =
    rawCategory === "Photo Frames"
      ? "Frames"
      : rawCategory === "Photo Calendars"
        ? "Calendars"
        : rawCategory === "Photo Prints"
          ? "Polaroids"
          : rawCategory;
  const category = (VALID_ORDER_CATEGORIES.has(mappedCategory) && mappedCategory !== "Combo Collection"
    ? mappedCategory
    : "Albums") as CategoryName;
  const availability: Product["availability"] =
    d.availability === "Made to Order"
      ? "Made to Order"
      : d.availability === "Limited Stock" || record.stock <= 5
        ? "Limited Stock"
        : "In Stock";

  return {
    id: record.id,
    name: typeof d.name === "string" && d.name.trim() ? d.name : record.id,
    category,
    price: Number(record.price) || 0,
    img,
    gallery: gallery.length > 0 ? gallery : [img],
    description: typeof d.description === "string" ? d.description : "",
    includedItems: Array.isArray(d.includedItems)
      ? d.includedItems.filter((x): x is string => typeof x === "string")
      : [],
    availability,
    rating: typeof d.rating === "number" ? d.rating : 4.9,
    reviewCount: typeof d.reviewCount === "number" ? d.reviewCount : 0,
    bestseller: Boolean(d.bestseller),
    featured: Boolean(d.featured),
    dimensionsLabel: typeof d.dimensionsLabel === "string" ? d.dimensionsLabel : "Format",
    materialLabel: typeof d.materialLabel === "string" ? d.materialLabel : "Finish",
    sizeOptions: [{ label: "Standard", price: Number(record.price) || 0 }],
    optionGroups: [],
    allowMonogram: Boolean(d.allowMonogram),
    monogramLabel: typeof d.monogramLabel === "string" ? d.monogramLabel : undefined,
    monogramPlaceholder:
      typeof d.monogramPlaceholder === "string" ? d.monogramPlaceholder : undefined,
  };
}

export async function fetchPublishedCatalogueFromApi(
  limit = 50
): Promise<ServerCatalogueRecord[]> {
  const res = await apiClient.get<{ items: ServerCatalogueRecord[] }>(
    `/catalogue?page=1&limit=${limit}`
  );
  return res.items ?? [];
}

export interface ServerPublicV2InventoryRecord {
  sku: string;
  productId: string;
  stock: number;
  active: boolean;
}

export async function fetchPublicV2InventoryFromApi(): Promise<
  ServerPublicV2InventoryRecord[]
> {
  const res = await apiClient.get<{ items: ServerPublicV2InventoryRecord[] }>(
    "/catalogue/inventory"
  );
  return res.items ?? [];
}

export async function fetchPublishedCatalogueProductFromApi(
  productId: string
): Promise<ServerCatalogueRecord | null> {
  try {
    const res = await apiClient.get<{ product: ServerCatalogueRecord }>(
      `/catalogue/${encodeURIComponent(productId)}`
    );
    return res.product ?? null;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 404) {
      return null;
    }
    throw err;
  }
}
