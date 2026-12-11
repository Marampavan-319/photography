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
    price: 399,
    img: "/images/catalogue/frame_12x8.jpg",
    gallery: [
      "/images/catalogue/frame_12x8.jpg",
      "/images/catalogue/frame_12x18.jpg",
    ],
    description:
      "Your Beautiful Memories Deserve a Special Place. Ready-to-hang wall photo frame available in 12 × 8 Frame and 12 × 18 Frame sizes.",
    includedItems: [
      "12 × 8 Frame — ₹399",
      "12 × 18 Frame — ₹599",
    ],
    availability: "In Stock",
    rating: 4.9,
    reviewCount: 31,
    featured: true,
    dimensionsLabel: "Available Size",
    materialLabel: "Finish",
    sizeOptions: [
      { label: "12 × 8", price: 399 },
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
];

export const DEFAULT_CUSTOMER_PROFILE: CustomerProfile = {
  id: "cust-ananya-01",
  name: "Ananya Sharma",
  email: "ananya.sharma@example.in",
  phone: "+91 98450 11234",
  city: "Bengaluru, Karnataka",
  status: "Active",
  registeredAt: "14 Oct 2026",
};

export const DEMO_CUSTOMER_PROFILE: CustomerProfile = {
  id: "cust-meera-01",
  name: "Meera Nair",
  email: "meera.nair@mindfulphoto.in",
  phone: "+91 98450 22991",
  city: "Bengaluru, Karnataka",
  status: "Active",
  registeredAt: "02 Nov 2026",
};

export const DEFAULT_CUSTOMERS: CustomerProfile[] = [
  DEMO_CUSTOMER_PROFILE,
  DEFAULT_CUSTOMER_PROFILE,
  {
    id: "cust-rohan-01",
    name: "Rohan Deshmukh",
    email: "rohan.d@example.in",
    phone: "+91 97650 11234",
    city: "Pune, Maharashtra",
    status: "Active",
    registeredAt: "18 Nov 2026",
  },
  {
    id: "cust-priya-01",
    name: "Priya Kulkarni",
    email: "priya.k@example.in",
    phone: "+91 98201 77610",
    city: "Mumbai, Maharashtra",
    status: "Active",
    registeredAt: "24 Nov 2026",
  },
];

export const DEFAULT_AMBASSADOR_PROFILE: AmbassadorProfile = {
  id: "amb-ananya-rao",
  name: "Ananya Rao",
  email: "ananya.rao@mindfulphoto.in",
  phone: "+91 98801 44520",
  city: "Bengaluru, Karnataka",
  social: "@ananyarao.frames",
  bio: "Fine-art wedding storyteller & Mindful Photography studio partner in Bengaluru.",
  referralCode: "ANANYA-MP10",
  tier: "Gold Studio Partner (10% Commission)",
  status: "Active",
  registeredAt: "15 Oct 2026",
  referredCustomersCount: 14,
  referredOrdersCount: 18,
  totalCommissionEarned: 4850,
};

export const DEFAULT_AMBASSADORS: AmbassadorProfile[] = [
  DEFAULT_AMBASSADOR_PROFILE,
  {
    id: "amb-vikram-01",
    name: "Vikram Sen",
    email: "vikram.sen@mindfulphoto.in",
    phone: "+91 98301 66712",
    city: "Kolkata, West Bengal",
    social: "@vikramsen.weddings",
    bio: "Fine-art destination wedding photographer and archival print curator.",
    referralCode: "VIKRAM-MP10",
    tier: "Gold Studio Partner (10% Commission)",
    status: "Active",
    registeredAt: "29 Oct 2026",
    referredCustomersCount: 9,
    referredOrdersCount: 12,
    totalCommissionEarned: 3420,
  },
  {
    id: "amb-kavya-01",
    name: "Kavya Menon",
    email: "kavya.menon@mindfulphoto.in",
    phone: "+91 98950 22314",
    city: "Kochi, Kerala",
    social: "@kavyamenon.stories",
    bio: "Editorial portrait artist and bespoke wedding album consultant.",
    referralCode: "KAVYA-MP10",
    tier: "Silver Studio Partner (10% Commission)",
    status: "Inactive",
    registeredAt: "04 Nov 2026",
    referredCustomersCount: 4,
    referredOrdersCount: 5,
    totalCommissionEarned: 1180,
  },
];

export const DEFAULT_AMBASSADOR_APPLICATIONS: AmbassadorApplication[] = [
  {
    id: "app-1001",
    customerId: "cust-rohan-01",
    fullName: "Rohan Deshmukh",
    email: "rohan.d@example.in",
    phone: "+91 97650 11234",
    socialLinks: "https://instagram.com/rohan.frames · @rohandeshmukh",
    reason:
      "I lead a college photography collective in Pune and frequently recommend Mindful Photography layflat albums to graduating students and families.",
    experience: "3 years organizing campus photo exhibitions and portrait drives.",
    status: "Pending",
    submittedAt: "08 Dec 2026",
  },
  {
    id: "app-1002",
    customerId: "cust-priya-01",
    fullName: "Priya Kulkarni",
    email: "priya.k@example.in",
    phone: "+91 98201 77610",
    socialLinks: "https://instagram.com/priyakulkarni.studio",
    reason:
      "I style family portrait walls in Mumbai and want to share solid walnut frames and cotton rag print sets with my interior clients.",
    experience: "Interior stylist collaborating with boutique portrait studios.",
    status: "Pending",
    submittedAt: "07 Dec 2026",
  },
  {
    id: "app-0998",
    customerId: "cust-ananya-rao",
    fullName: "Ananya Rao",
    email: "ananya.rao@mindfulphoto.in",
    phone: "+91 98801 44520",
    socialLinks: "@ananyarao.frames (Instagram · 24.5K)",
    reason:
      "Wedding & lifestyle storyteller partnering with families across South India.",
    experience: "5 years as lead wedding photographer in Bengaluru.",
    status: "Approved",
    submittedAt: "12 Oct 2026",
    reviewedAt: "15 Oct 2026",
    reviewNotes: "Strong portfolio alignment and verified Bengaluru studio referrals.",
  },
];

export const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: "addr-1",
    label: "Home · Indiranagar",
    recipientName: "Ananya Sharma",
    street: "14, 12th Main Road, HAL 2nd Stage, Indiranagar",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560008",
    phone: "+91 98450 11234",
    isDefault: true,
  },
  {
    id: "addr-2",
    label: "Studio · Koramangala",
    recipientName: "Ananya Sharma",
    street: "88, 4th Block, Koramangala",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560034",
    phone: "+91 98450 11234",
    isDefault: false,
  },
];

export const DEFAULT_WISHLIST_IDS: string[] = ["mp-albums-01", "mp-frames-01"];

export const DEFAULT_CART_ITEMS: CartItem[] = [
  {
    cartItemId: "seed-1",
    productId: "mp-albums-01",
    name: "Studio Photo Album",
    category: "Albums" as CategoryName,
    price: 2199,
    qty: 1,
    img: "/images/cat_photo_albums.jpg",
    meta: "A4 · 80 Photos",
    options: {
      Size: "A4",
      "Photo Capacity": "80 Photos",
    },
    uploadedPhoto: {
      dataUrl: "/images/cat_photo_albums.jpg",
      fileName: "family_album_cover_sample.jpg",
      fileSize: 695556,
      mimeType: "image/jpeg",
    },
  },
  {
    cartItemId: "seed-2",
    productId: "mp-polaroids-01",
    name: "Polaroid Photos",
    category: "Polaroids" as CategoryName,
    price: 99,
    qty: 2,
    img: "/images/cat_photo_prints.jpg",
    meta: "10 Photos Package",
    options: {
      Size: "10 Photos Package",
    },
    uploadedPhoto: {
      dataUrl: "/images/cat_photo_prints.jpg",
      fileName: "polaroid_series_sample.jpg",
      fileSize: 712942,
      mimeType: "image/jpeg",
    },
  },
];

export const DEFAULT_ORDERS: CustomerOrder[] = [
  {
    id: "ord-8410",
    orderNumber: "MP-2026-8410",
    customerId: "cust-meera-01",
    customerEmail: "meera.nair@mindfulphoto.in",
    customerName: "Meera Nair",
    date: "05 Dec 2026",
    status: "Quality Check",
    stageIndex: 4, // 0..7 => Quality Check
    items: [
      {
        productId: "mp-albums-01",
        name: "Studio Photo Album",
        category: "Albums",
        img: "/images/cat_photo_albums.jpg",
        qty: 1,
        price: 2399,
        meta: "A4 · 100 Photos",
        uploadedPhoto: {
          dataUrl: "/images/cat_photo_albums.jpg",
          fileName: "family_album_cover_photo.jpg",
          fileSize: 695556,
          mimeType: "image/jpeg",
        },
      },
    ],
    subtotal: 2399,
    gst: 288,
    total: 2687,
    paymentMethod: "UPI / QR (GPay)",
    deliveryAddress:
      "Home · Indiranagar — 14, 12th Main Road, HAL 2nd Stage, Bengaluru 560008, Karnataka",
    estimatedDispatch: "10 Dec 2026",
  },
  {
    id: "ord-7902",
    orderNumber: "MP-2026-7902",
    customerId: "cust-ananya-01",
    customerEmail: "ananya.sharma@example.in",
    customerName: "Ananya Sharma",
    date: "14 Nov 2026",
    status: "Delivery",
    stageIndex: 7, // Delivered
    items: [
      {
        productId: "mp-frames-01",
        name: "Studio Photo Frame",
        category: "Frames",
        img: "/images/cat_photo_frames.jpg",
        qty: 1,
        price: 599,
        meta: "12 × 18",
        uploadedPhoto: {
          dataUrl: "/images/cat_photo_frames.jpg",
          fileName: "family_landscape_frame.jpg",
          fileSize: 705372,
          mimeType: "image/jpeg",
        },
      },
    ],
    subtotal: 599,
    gst: 72,
    total: 671,
    paymentMethod: "Credit Card (Visa)",
    deliveryAddress:
      "Studio · Koramangala — 88, 4th Block, Koramangala, Bengaluru 560034, Karnataka",
    estimatedDispatch: "Delivered on 18 Nov 2026",
  },
];

export const DEFAULT_REVIEWS: ProductReview[] = [
  {
    id: "rev-1",
    productId: "mp-albums-01",
    productName: "Studio Photo Album",
    author: "Meera & Karthik Nair",
    city: "Bengaluru",
    rating: 5,
    comment:
      "Our Signature album arrived beautifully finished and every print spread feels crisp and timeless.",
    date: "02 Dec 2026",
    verified: true,
  },
  {
    id: "rev-2",
    productId: "mp-frames-01",
    productName: "Studio Photo Frame",
    author: "Priya Kulkarni",
    city: "Mumbai",
    rating: 5,
    comment:
      "Ordered the 12 × 18 frame for our living room portrait—clean finish and sturdy mounting.",
    date: "27 Nov 2026",
    verified: true,
  },
  {
    id: "rev-3",
    productId: "mp-calendars-01",
    productName: "Wall Calendar",
    author: "Rohan Deshmukh",
    city: "Pune",
    rating: 5,
    comment:
      "The 6-Page Wall Calendar print clarity is sharp and made a wonderful gift for grandparents.",
    date: "21 Nov 2026",
    verified: true,
  },
  {
    id: "rev-4",
    productId: "mp-polaroids-01",
    productName: "Polaroid Photos",
    author: "Kavya Menon",
    city: "Kochi",
    rating: 5,
    comment:
      "The 10 Photos Package has warm colour tones and crisp borders—looks great on our memory wall.",
    date: "16 Nov 2026",
    verified: true,
  },
];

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
