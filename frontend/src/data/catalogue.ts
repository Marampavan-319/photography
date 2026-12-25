import { catalogueAsset } from "@/lib/catalogue-image-src";
import type {
  AmbassadorApplication,
  AmbassadorProfile,
  CartItem,
  CategoryName,
  CustomerOrder,
  CustomerProfile,
  OrderStage,
  Product,
  ProductReview,
  SavedAddress,
} from "@/types/store";

export const CATEGORIES: {
  name: CategoryName;
  subtitle: string;
  img: string;
}[] = [
  {
    name: "Albums",
    subtitle: "A4, A3 & Signature albums",
    img: catalogueAsset("album_premium", "category:albums"),
  },
  {
    name: "Frames",
    subtitle: "12 × 8 & 12 × 18 frames",
    img: catalogueAsset("frame_12x8", "category:frames"),
  },
  {
    name: "Calendars",
    subtitle: "3-Page & 6-Page wall calendars",
    img: catalogueAsset("calendar_3p", "category:calendars"),
  },
  {
    name: "Polaroids",
    subtitle: "10 Photos Package",
    img: catalogueAsset("polaroid_10", "category:polaroids"),
  },
  {
    name: "Mini Albums",
    subtitle: "Family Mini & Family Memories",
    img: catalogueAsset("family_mini_budget", "category:mini-albums"),
  },
  {
    name: "Journal Books",
    subtitle: "Normal & Max Journey Books",
    img: catalogueAsset("journey_book_normal", "category:journal-books"),
  },
];

// Product Catalogue aligned with Mindful Memories Photo Studio Pricing Catalogue.
export const PRODUCTS: Product[] = [
  {
    id: "mp-albums-01",
    name: "Studio Photo Album",
    category: "Albums",
    price: NaN,
    img: catalogueAsset("album_premium", "mp-albums-01"),
    gallery: [
      catalogueAsset("album_premium", "mp-albums-01"),
      catalogueAsset("album_signature", "mp-albums-01"),
      catalogueAsset("album_hardcover", "mp-albums-01"),
      catalogueAsset("addon_suitcase_album", "mp-albums-01"),
    ],
    description:
      "Turn Your Favourite Moments Into Timeless Memories. Available in A4, A3 Premium, and Signature (Hardcover) formats across 80, 100, 150, and 200 Photos.",
    includedItems: [
      "Premium Album (A4 / A3 Premium / Signature)",
      "Photo Count options: 80, 100, 150, or 200 Photos",
      "Available Add-Ons: 6-Page Calendar, Mixing Sheets, Suitcase-Type Album",
    ],
    availability: "In Stock",
    bestseller: true,
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Photo Capacity",
    sizeOptions: [
      {
        label: "A3",
        variantName: "Studio Photo Album — A3 Premium",
        img: catalogueAsset("album_premium", "mp-albums-01", "A3"),
        price: NaN,
      },
      {
        label: "A4",
        variantName: "Studio Photo Album — A4",
        img: catalogueAsset("album_hardcover", "mp-albums-01", "A4"),
        price: NaN,
      },
      {
        label: "Signature",
        variantName: "Studio Photo Album — Signature",
        img: catalogueAsset("album_signature", "mp-albums-01", "Signature"),
        price: NaN,
      },
    ],
    photoCountPrices: {
      A4: {
        "80 Photos": NaN,
        "100 Photos": NaN,
        "150 Photos": NaN,
        "200 Photos": NaN,
      },
      A3: {
        "80 Photos": NaN,
        "100 Photos": NaN,
        "150 Photos": NaN,
        "200 Photos": NaN,
      },
      Signature: {
        "80 Photos": NaN,
        "100 Photos": NaN,
        "150 Photos": NaN,
        "200 Photos": NaN,
      },
    },
    optionGroups: [
      {
        label: "Size",
        choices: ["A3", "A4", "Signature"],
      },
      {
        label: "Photo Capacity",
        choices: ["80 Photos", "100 Photos", "150 Photos", "200 Photos"],
      },
    ],
    allowMonogram: true,
    monogramLabel: "Album Title / Name (Optional)",
    monogramPlaceholder: "e.g., Family Memories · 2026",
  },
  {
    id: "mp-frames-01",
    name: "Studio Photo Frame",
    category: "Frames",
    price: NaN,
    img: catalogueAsset("frame_12x8", "mp-frames-01"),
    gallery: [
      catalogueAsset("frame_12x8", "mp-frames-01"),
      catalogueAsset("frame_12x18", "mp-frames-01"),
    ],
    description:
      "Your Beautiful Memories Deserve a Special Place. Ready-to-hang wall photo frame available in 12 × 8 Frame and 12 × 18 Frame sizes.",
    includedItems: [
      "12 × 8 Frame",
      "12 × 18 Frame",
    ],
    availability: "In Stock",
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Finish",
    sizeOptions: [
      { label: "12 × 8", price: NaN },
      { label: "12 × 18", price: NaN },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["12 × 8", "12 × 18"],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-calendars-01",
    name: "Wall Calendar",
    category: "Calendars",
    price: NaN,
    img: catalogueAsset("calendar_3p", "mp-calendars-01"),
    gallery: [
      catalogueAsset("calendar_3p", "mp-calendars-01"),
      catalogueAsset("calendar_6p", "mp-calendars-01"),
    ],
    description:
      "Your Beautiful Memories Deserve a Special Place. Wall Calendar available in 3-Page Wall Calendar and 6-Page Wall Calendar formats.",
    includedItems: [
      "3-Page Wall Calendar",
      "6-Page Wall Calendar",
    ],
    availability: "In Stock",
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Format",
    sizeOptions: [
      { label: "3 Pages", price: NaN },
      { label: "6 Pages", price: NaN },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["3 Pages", "6 Pages"],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-polaroids-01",
    name: "Polaroid Photos",
    category: "Polaroids",
    price: NaN,
    img: catalogueAsset("polaroid_10", "mp-polaroids-01"),
    gallery: [catalogueAsset("polaroid_10", "mp-polaroids-01")],
    description:
      "10 Polaroid Photos printed with classic crisp white borders.",
    includedItems: [
      "10 Polaroid Photos",
    ],
    availability: "In Stock",
    dimensionsLabel: "Available Size",
    materialLabel: "Package",
    sizeOptions: [{ label: "10 Photos Package", price: NaN }],
    optionGroups: [
      {
        label: "Size",
        choices: ["10 Photos Package"],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-mini-01",
    name: "Family Mini – Budget Combo",
    category: "Mini Albums",
    price: NaN,
    img: catalogueAsset("family_mini_budget", "mp-mini-01"),
    gallery: [catalogueAsset("family_mini_budget", "mp-mini-01")],
    description: "Every Family Has a Story Worth Keeping Forever.",
    includedItems: [
      "1 × 12×8 Framed Family Portrait",
      "1 Wall-Mounted 3-Page Calendar",
      "5 Polaroid Photos",
    ],
    availability: "In Stock",
    dimensionsLabel: "Available Combo",
    materialLabel: "Edition",
    sizeOptions: [
      {
        label: "Budget Combo",
        variantName: "Family Mini – Budget Combo",
        img: catalogueAsset("family_mini_budget", "mp-mini-01", "Budget Combo"),
        price: NaN,
        description: "Every Family Has a Story Worth Keeping Forever.",
        specs: [
          "1 × 12×8 Framed Family Portrait",
          "1 Wall-Mounted 3-Page Calendar",
          "5 Polaroid Photos",
        ],
      },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["Budget Combo"],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-mini-02",
    name: "Family Memories – Premium Combo",
    category: "Mini Albums",
    price: NaN,
    img: catalogueAsset("family_memories_mini_premium", "mp-mini-02"),
    gallery: [catalogueAsset("family_memories_mini_premium", "mp-mini-02")],
    description: "Every Family Has a Story Worth Keeping Forever.",
    includedItems: [
      "1 (One) 12×18 Framed Family Portrait",
      "100-Photo A4 Album",
      "1 Wall-Mounted 6-Page Calendar",
      "10 Polaroid Photos",
    ],
    availability: "In Stock",
    dimensionsLabel: "Available Combo",
    materialLabel: "Edition",
    sizeOptions: [
      {
        label: "Premium Combo",
        variantName: "Family Memories – Premium Combo",
        img: catalogueAsset("family_memories_mini_premium", "mp-mini-02", "Premium Combo"),
        price: NaN,
        description: "Every Family Has a Story Worth Keeping Forever.",
        specs: [
          "1 (One) 12×18 Framed Family Portrait",
          "100-Photo A4 Album",
          "1 Wall-Mounted 6-Page Calendar",
          "10 Polaroid Photos",
        ],
      },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["Premium Combo"],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-journal-01",
    name: "Journey Book",
    category: "Journal Books",
    price: NaN,
    img: catalogueAsset("journey_book_normal", "mp-journal-01"),
    gallery: [
      catalogueAsset("journey_book_normal", "mp-journal-01"),
      catalogueAsset("journey_book_max", "mp-journal-01"),
    ],
    description:
      "Our Most Loved New Arrival! Your Memories. Your Journey. Your Story – Beautifully Preserved.",
    includedItems: [
      "Normal Journey Book: Size: 5 × 7 inches · Pages: 9 Pages · Photos: 36 Photos · Layout: 2 Photos per Side",
      "Max Journey Book: Size: 8 × 10 inches · Pages: 9 Pages · Photos: 54 / 72 Photos · Layout: 3 / 4 Photos per Side",
    ],
    availability: "Made to Order",
    dimensionsLabel: "Available Type",
    materialLabel: "Edition",
    sizeOptions: [
      {
        label: "Normal",
        variantName: "Normal Journey Book",
        img: catalogueAsset("journey_book_normal", "mp-journal-01", "Normal"),
        price: NaN,
        description:
          "Your Memories. Your Journey. Your Story – Beautifully Preserved.",
        specs: [
          "Size: 5 × 7 inches",
          "Pages: 9 Pages",
          "Photos: 36 Photos",
          "Layout: 2 Photos per Side",
        ],
      },
      {
        label: "Max",
        variantName: "Max Journey Book",
        img: catalogueAsset("journey_book_max", "mp-journal-01", "Max"),
        price: NaN,
        description:
          "Your Memories. Your Journey. Your Story – Beautifully Preserved.",
        specs: [
          "Size: 8 × 10 inches",
          "Pages: 9 Pages",
          "Photos: 54 / 72 Photos",
          "Layout: 3 / 4 Photos per Side",
        ],
      },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["Normal", "Max"],
      },
    ],
    allowMonogram: false,
  },
];

export const ORDER_STAGES: OrderStage[] = [
  "Order Placed",
  "Order Confirmed",
  "Manufacturer Processing",
  "Production",
  "Quality Check",
  "Packaging",
  "Dispatch",
  "Delivery",
  "Delivered",
];

export const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  id: "", name: "", email: "", phone: "", city: "", status: "Active", registeredAt: "",
};
export const DEMO_CUSTOMER_PROFILE: CustomerProfile = DEFAULT_CUSTOMER_PROFILE;
export const DEFAULT_CUSTOMERS: CustomerProfile[] = [];
export const DEFAULT_AMBASSADOR_PROFILE: AmbassadorProfile = {
  id: "", name: "", email: "", phone: "", city: "", social: "", bio: "",
  referralCode: "", tier: "", status: "Inactive", registeredAt: "",
  referredCustomersCount: 0, referredOrdersCount: 0, totalCommissionEarned: 0,
};
export const DEFAULT_AMBASSADORS: AmbassadorProfile[] = [];
export const DEFAULT_AMBASSADOR_APPLICATIONS: AmbassadorApplication[] = [];
export const DEFAULT_ADDRESSES: SavedAddress[] = [];
export const DEFAULT_WISHLIST_IDS: string[] = [];
export const DEFAULT_CART_ITEMS: CartItem[] = [];
export const DEFAULT_ORDERS: CustomerOrder[] = [];
export const DEFAULT_REVIEWS: ProductReview[] = [];

export function formatINR(amount: number): string {
  return Number.isFinite(amount) ? "₹" + Math.round(amount).toLocaleString("en-IN") : "Price unavailable";
}

export function resolveProductPrice(
  product: Product,
  selectedSize?: string,
  selectedCapacity?: string
): { price: number; priceOnRequest: boolean; display: string } {
  const chosenSize = selectedSize ?? product.sizeOptions[0]?.label;
  const capacityPrice =
    chosenSize && selectedCapacity
      ? product.photoCountPrices?.[chosenSize]?.[selectedCapacity]
      : undefined;

  if (chosenSize && selectedCapacity && product.photoCountPrices) {
    return {
      price: capacityPrice ?? NaN,
      priceOnRequest: false,
      display: formatINR(capacityPrice ?? NaN),
    };
  }

  const sizeOpt =
    product.sizeOptions.find((opt) => opt.label === chosenSize) ??
    product.sizeOptions[0];

  const isOnRequest = Boolean(sizeOpt?.priceOnRequest ?? product.priceOnRequest);
  const resolvedPrice = sizeOpt?.price ?? NaN;
  const display = isOnRequest
    ? sizeOpt?.priceLabel ?? product.priceLabel ?? "Contact for Price"
    : formatINR(resolvedPrice);

  return {
    price: resolvedPrice,
    priceOnRequest: isOnRequest,
    display,
  };
}

export function getProductById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

/** Update the shared in-memory catalogue without changing the stable product ID. */
export function updateProductCatalogue(updated: Product): { ok: true } | { ok: false; error: string } {
  const index = PRODUCTS.findIndex((product) => product.id === updated.id);
  if (index < 0) return { ok: false, error: "This product no longer exists in the catalogue." };
  if (!updated.name?.trim() || !updated.img?.trim() || !updated.category || !Array.isArray(updated.gallery) || !Array.isArray(updated.sizeOptions)) {
    return { ok: false, error: "Product name, category, main image, gallery and size options are required." };
  }
  if (!Number.isFinite(updated.price) || updated.price < 0 || updated.sizeOptions.some((option) => !Number.isFinite(option.price) || option.price < 0)) {
    return { ok: false, error: "Product prices must be valid non-negative numbers." };
  }
  const previous = PRODUCTS[index];
  if (updated.price !== previous.price || JSON.stringify(updated.sizeOptions.map(o => [o.label,o.price])) !== JSON.stringify(previous.sizeOptions.map(o => [o.label,o.price])) || JSON.stringify(updated.photoCountPrices) !== JSON.stringify(previous.photoCountPrices)) return {ok:false,error:"Pricing and sellable variants are managed by the database."};
  Object.assign(previous, updated);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("mp-catalogue-updated"));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}
