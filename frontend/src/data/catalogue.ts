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
    img: "/images/catalogue/album_premium.jpg",
  },
  {
    name: "Frames",
    subtitle: "12 × 8 & 12 × 18 frames",
    img: "/images/catalogue/frame_12x8.jpg",
  },
  {
    name: "Calendars",
    subtitle: "3-Page & 6-Page wall calendars",
    img: "/images/catalogue/calendar_3p.jpg",
  },
  {
    name: "Polaroids",
    subtitle: "10 Photos Package",
    img: "/images/catalogue/polaroid_10.jpg",
  },
  {
    name: "Mini Albums",
    subtitle: "Mini memory editions",
    img: "/images/catalogue/dads_love_budget.jpg",
  },
  {
    name: "Journal Books",
    subtitle: "Journey Book keepsakes",
    img: "/images/catalogue/journey_book.jpg",
  },
];

// Product Catalogue aligned with Mindful Memories Photo Studio Pricing Catalogue.
export const PRODUCTS: Product[] = [
  {
    id: "mp-albums-01",
    name: "Studio Photo Album",
    category: "Albums",
    price: 2199,
    img: "/images/catalogue/album_premium.jpg",
    gallery: [
      "/images/catalogue/album_premium.jpg",
      "/images/catalogue/album_signature.jpg",
      "/images/catalogue/album_hardcover.jpg",
      "/images/catalogue/addon_suitcase_album.jpg",
    ],
    description:
      "Turn Your Favourite Moments Into Timeless Memories. Available in A4, A3 Premium, and Signature (Hardcover) formats across 80, 100, 150, and 200 Photos.",
    includedItems: [
      "Premium Album (A4 / A3 Premium / Signature)",
      "Photo Count options: 80, 100, 150, or 200 Photos",
      "Available Add-Ons: 6-Page Calendar, Mixing Sheets, Suitcase-Type Album",
    ],
    availability: "In Stock",
    rating: 5.0,
    reviewCount: 42,
    bestseller: true,
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Photo Capacity",
    sizeOptions: [
      { label: "A3", price: 2799 },
      { label: "A4", price: 2199 },
      { label: "Signature", price: 3299 },
    ],
    photoCountPrices: {
      A4: {
        "80 Photos": 2199,
        "100 Photos": 2399,
        "150 Photos": 2999,
        "200 Photos": 3799,
      },
      A3: {
        "80 Photos": 2799,
        "100 Photos": 2999,
        "150 Photos": 3699,
        "200 Photos": 4399,
      },
      Signature: {
        "80 Photos": 3299,
        "100 Photos": 3499,
        "150 Photos": 4099,
        "200 Photos": 4799,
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
    price: 299,
    img: "/images/catalogue/frame_12x8.jpg",
    gallery: [
      "/images/catalogue/frame_12x8.jpg",
      "/images/catalogue/frame_12x18.jpg",
    ],
    description:
      "Your Beautiful Memories Deserve a Special Place. Ready-to-hang wall photo frame available in 12 × 8 Frame and 12 × 18 Frame sizes.",
    includedItems: [
      "12 × 8 Frame — ₹299",
      "12 × 18 Frame — ₹599",
    ],
    availability: "In Stock",
    rating: 4.9,
    reviewCount: 31,
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Finish",
    sizeOptions: [
      { label: "12 × 8", price: 299 },
      { label: "12 × 18", price: 599 },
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
    price: 349,
    img: "/images/catalogue/calendar_3p.jpg",
    gallery: [
      "/images/catalogue/calendar_3p.jpg",
      "/images/catalogue/calendar_6p.jpg",
    ],
    description:
      "Your Beautiful Memories Deserve a Special Place. Wall Calendar available in 3-Page Wall Calendar and 6-Page Wall Calendar formats.",
    includedItems: [
      "3-Page Wall Calendar — ₹349",
      "6-Page Wall Calendar — ₹649",
    ],
    availability: "In Stock",
    rating: 4.8,
    reviewCount: 19,
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Format",
    sizeOptions: [
      { label: "3 Pages", price: 349 },
      { label: "6 Pages", price: 649 },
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
    price: 99,
    img: "/images/catalogue/polaroid_10.jpg",
    gallery: ["/images/catalogue/polaroid_10.jpg"],
    description:
      "10 Polaroid Photos printed with classic crisp white borders.",
    includedItems: [
      "10 Polaroid Photos — ₹99",
    ],
    availability: "In Stock",
    rating: 4.9,
    reviewCount: 54,
    dimensionsLabel: "Available Size",
    materialLabel: "Package",
    sizeOptions: [{ label: "10 Photos Package", price: 99 }],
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
    name: "Mini Album Keepsake",
    category: "Mini Albums",
    price: 449,
    img: "/images/catalogue/dads_love_budget.jpg",
    gallery: [
      "/images/catalogue/dads_love_budget.jpg",
      "/images/catalogue/moms_champ_budget.jpg",
      "/images/catalogue/family_mini_budget.jpg",
    ],
    description:
      "Curated budget mini memory packages from the Mindful Memories catalogue.",
    includedItems: [
      "Daddy's Love Mini: 1 × 12×8 Framed Father-Daughter Portrait + 5 × Polaroid Photos — ₹449",
      "Mom's Little Champ Mini: 1 × 12×8 Framed Mother-Son Portrait + 5 × Polaroid Photos — ₹449",
      "Family Mini: 1 × 12×8 Framed Family Portrait + 1 × Wall-Mounted 3-Page Calendar + 5 × Polaroid Photos — ₹799",
    ],
    availability: "In Stock",
    rating: 4.9,
    reviewCount: 28,
    dimensionsLabel: "Available Edition",
    materialLabel: "Edition",
    sizeOptions: [
      { label: "Daddy's Love Mini", price: 449 },
      { label: "Mom's Little Champ Mini", price: 449 },
      { label: "Family Mini", price: 799 },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: [
          "Daddy's Love Mini",
          "Mom's Little Champ Mini",
          "Family Mini",
        ],
      },
    ],
    allowMonogram: false,
  },
  {
    id: "mp-journal-01",
    name: "Journey Book",
    category: "Journal Books",
    price: 0,
    priceOnRequest: true,
    priceLabel: "Contact for Price",
    img: "/images/catalogue/journey_book.jpg",
    gallery: ["/images/catalogue/journey_book.jpg"],
    description:
      "Custom Journey Book keepsake from the Mindful Memories catalogue.",
    includedItems: [
      "Journey Book (Standard Edition) — Contact for Price",
    ],
    availability: "Made to Order",
    rating: 5.0,
    reviewCount: 15,
    dimensionsLabel: "Available Size",
    materialLabel: "Edition",
    sizeOptions: [
      {
        label: "Standard Edition",
        price: 0,
        priceOnRequest: true,
        priceLabel: "Contact for Price",
      },
    ],
    optionGroups: [
      {
        label: "Size",
        choices: ["Standard Edition"],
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
  return "₹" + Math.round(amount).toLocaleString("en-IN");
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

  if (typeof capacityPrice === "number") {
    return {
      price: capacityPrice,
      priceOnRequest: false,
      display: formatINR(capacityPrice),
    };
  }

  const sizeOpt =
    product.sizeOptions.find((opt) => opt.label === chosenSize) ??
    product.sizeOptions[0];

  const isOnRequest = Boolean(sizeOpt?.priceOnRequest ?? product.priceOnRequest);
  const resolvedPrice = sizeOpt?.price ?? product.price;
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
  PRODUCTS[index] = { ...updated };
  if (typeof window !== "undefined") window.dispatchEvent(new Event("mp-catalogue-updated"));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}
