import { PRODUCTS } from "@/data/catalogue";
import type {
  CartItem,
  CustomerOrder,
  CustomerProfile,
  ProductReview,
  SavedAddress,
  SupportTicket,
} from "@/types/store";
import type { ApprovedAmbassador, SharedAmbassadorApplication } from "@/lib/portal-data";

const SEEDED_KEY = "mp_demo_dataset_seeded_v1";
const PROFILE_PREFIX = "mp_customer_profile_v1:";
const ORDERS_PREFIX = "mp_orders_v1:";
const WISHLIST_PREFIX = "mp_wishlist_v1:";
const CART_PREFIX = "mp_cart_v1:";
const ADDRESSES_PREFIX = "mp_addresses_v1:";
const TICKETS_PREFIX = "mp_support_tickets_v1:";

const samplePhoto = (fileName: string, image: string) => ({
  dataUrl: image,
  fileName,
  fileSize: 245000,
  mimeType: "image/jpeg",
});

function order(
  id: string,
  orderNumber: string,
  date: string,
  status: CustomerOrder["status"],
  stageIndex: number,
  productId: string,
  qty: number,
  deliveryAddress: string,
  paymentMethod: string,
  estimatedDispatch: string,
): CustomerOrder {
  const product = PRODUCTS.find((item) => item.id === productId);
  if (!product) throw new Error(`Demo product not found: ${productId}`);
  const subtotal = product.price * qty;
  const gst = Math.round(subtotal * 0.12);
  return {
    id,
    orderNumber,
    date,
    status,
    stageIndex,
    items: [{
      productId: product.id,
      name: product.name,
      category: product.category,
      img: product.img,
      qty,
      price: product.price,
      meta: product.optionGroups.map((group) => `${group.label}: ${group.choices[0]}`).join(" · "),
      uploadedPhoto: samplePhoto(`${id}-customer-photo.jpg`, product.img),
    }],
    subtotal,
    gst,
    total: subtotal + gst,
    paymentMethod,
    deliveryAddress,
    estimatedDispatch,
    referralCode: undefined,
  };
}

function putIfMissing(key: string, value: unknown) {
  if (window.localStorage.getItem(key) === null) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
}

export function seedDemoDataset() {
  if (typeof window === "undefined" || window.localStorage.getItem(SEEDED_KEY) === "true") return;

  const customers: CustomerProfile[] = [
    {
      id: "cust-demo-1001",
      name: "Aanya Rao",
      email: "aanya.rao@demo.mindfulphoto.in",
      phone: "+91 98765 10001",
      city: "Bengaluru, Karnataka",
      referredBy: "AMB-TWO-0002",
    },
    {
      id: "cust-demo-1002",
      name: "Rohan Iyer",
      email: "rohan.iyer@demo.mindfulphoto.in",
      phone: "+91 98765 10002",
      city: "Chennai, Tamil Nadu",
      referredBy: "AMB-TWO-0002",
    },
    {
      id: "cust-demo-1003",
      name: "Kavya Menon",
      email: "kavya.menon@demo.mindfulphoto.in",
      phone: "+91 98765 10003",
      city: "Kochi, Kerala",
      referredBy: "AMB-THREE-0003",
    },
    {
      id: "cust-demo-1004",
      name: "Dev Shah",
      email: "dev.shah@demo.mindfulphoto.in",
      phone: "+91 98765 10004",
      city: "Mumbai, Maharashtra",
    },
    {
      id: "cust-demo-1005",
      name: "Meera Nair",
      email: "meera.nair@mindfulphoto.in",
      phone: "+91 98450 22991",
      city: "Bengaluru, Karnataka",
      referredBy: "MP-DEMO-004",
    },
  ];

  const customerOrders: Record<string, CustomerOrder[]> = {
    "aanya.rao@demo.mindfulphoto.in": [
      order("demo-ord-1001", "MP-DEMO-1001", "07 Dec 2026", "Production", 3, "mp-albums-01", 1, "Aanya Rao · 22, Indiranagar, Bengaluru 560038, Karnataka", "UPI / QR (Demo)", "14 Dec 2026"),
      order("demo-ord-1002", "MP-DEMO-1002", "28 Nov 2026", "Delivery", 7, "mp-polaroids-01", 2, "Aanya Rao · 22, Indiranagar, Bengaluru 560038, Karnataka", "Credit Card (Demo)", "Delivered on 04 Dec 2026"),
    ],
    "rohan.iyer@demo.mindfulphoto.in": [
      order("demo-ord-1003", "MP-DEMO-1003", "06 Dec 2026", "Quality Check", 4, "mp-frames-01", 1, "Rohan Iyer · 8, Adyar, Chennai 600020, Tamil Nadu", "UPI / QR (Demo)", "12 Dec 2026"),
    ],
    "kavya.menon@demo.mindfulphoto.in": [
      order("demo-ord-1004", "MP-DEMO-1004", "05 Dec 2026", "Order Confirmed", 1, "mp-mini-01", 1, "Kavya Menon · 14, Panampilly Nagar, Kochi 682036, Kerala", "Net Banking (Demo)", "16 Dec 2026"),
    ],
    "dev.shah@demo.mindfulphoto.in": [
      order("demo-ord-1005", "MP-DEMO-1005", "02 Dec 2026", "Dispatch", 6, "mp-calendars-01", 1, "Dev Shah · 51, Bandra West, Mumbai 400050, Maharashtra", "UPI / QR (Demo)", "10 Dec 2026"),
    ],
    "meera.nair@mindfulphoto.in": [
      order("demo-ord-1006", "MP-DEMO-1006", "08 Dec 2026", "Order Placed", 0, "mp-albums-01", 1, "Meera Nair · 14, Indiranagar, Bengaluru 560038, Karnataka", "UPI / QR (Demo)", "18 Dec 2026"),
    ],
  };

  customers.forEach((customer) => {
    const emailKey = encodeURIComponent(customer.email.toLowerCase());
    putIfMissing(`${PROFILE_PREFIX}${emailKey}`, customer);
    putIfMissing(`${ORDERS_PREFIX}${emailKey}`, customerOrders[customer.email] ?? []);
    putIfMissing(`${WISHLIST_PREFIX}${emailKey}`, customer.email.startsWith("aanya.") ? ["mp-frames-01", "mp-albums-01"] : []);
    putIfMissing(`${ADDRESSES_PREFIX}${emailKey}`, [{
      id: `addr-${customer.id}`,
      label: "Home",
      recipientName: customer.name,
      street: "Demo Address, Main Road",
      city: customer.city.split(",")[0],
      state: customer.city.split(", ")[1] ?? "India",
      pincode: "600001",
      phone: customer.phone,
      isDefault: true,
    } satisfies SavedAddress]);
    putIfMissing(`${TICKETS_PREFIX}${emailKey}`, customer.email.startsWith("aanya.") ? [{
      id: "ticket-demo-1001",
      name: customer.name,
      email: customer.email,
      subject: "Update delivery instructions",
      orderId: "demo-ord-1001",
      message: "Please call before delivery. This is a sample support request.",
      createdAt: "08 Dec 2026",
      status: "In Review",
    } satisfies SupportTicket] : []);
  });

  const aanyaEmail = encodeURIComponent("aanya.rao@demo.mindfulphoto.in");
  const frame = PRODUCTS.find((item) => item.id === "mp-frames-01")!;
  const cart: CartItem[] = [{
    cartItemId: "demo-cart-1001",
    productId: frame.id,
    name: frame.name,
    category: frame.category,
    price: frame.price,
    qty: 1,
    img: frame.img,
    meta: "12 × 8",
    options: { Size: "12 × 8" },
    uploadedPhoto: samplePhoto("aanya-family-portrait.jpg", frame.img),
  }];
  putIfMissing(`${CART_PREFIX}${aanyaEmail}`, cart);

  const approvedAmbassadors: ApprovedAmbassador[] = [{
    id: "AMB-0004",
    name: "Meera Kapoor",
    email: "meera.kapoor@demo.mindfulphoto.in",
    password: "DemoAmb@2026",
    referralCode: "MP-DEMO-004",
    approvedAt: "01 Dec 2026",
    applicationId: "APP-DEMO-1003",
    active: true,
  }];
  const savedAmbassadors = JSON.parse(window.localStorage.getItem("mp_approved_ambassadors_v1") || "[]") as ApprovedAmbassador[];
  const mergedAmbassadors = [...savedAmbassadors];
  approvedAmbassadors.forEach((account) => {
    if (!mergedAmbassadors.some((saved) => saved.id === account.id || saved.email.toLowerCase() === account.email.toLowerCase())) {
      mergedAmbassadors.push(account);
    }
  });
  window.localStorage.setItem("mp_approved_ambassadors_v1", JSON.stringify(mergedAmbassadors));

  const applications: SharedAmbassadorApplication[] = [
    {
      id: "APP-DEMO-1001",
      name: "Nisha Verma",
      email: "nisha.verma@demo.mindfulphoto.in",
      phone: "+91 98765 20001",
      social: "@nishacreates",
      about: "Lifestyle photographer interested in showcasing keepsake products.",
      submittedAt: "08 Dec 2026",
      status: "Pending",
    },
    {
      id: "APP-DEMO-1002",
      name: "Arjun Das",
      email: "arjun.das@demo.mindfulphoto.in",
      phone: "+91 98765 20002",
      social: "@arjundesigns",
      about: "Campus and event creator with an engaged local audience.",
      submittedAt: "06 Dec 2026",
      status: "Pending",
    },
    {
      id: "APP-DEMO-1003",
      name: "Meera Kapoor",
      email: "meera.kapoor@demo.mindfulphoto.in",
      phone: "+91 98765 20003",
      social: "@meeracaptures",
      about: "Approved demo Ambassador account for testing referral attribution.",
      submittedAt: "01 Dec 2026",
      status: "Approved",
      ambassadorAccountId: "AMB-0004",
      referralCode: "MP-DEMO-004",
    },
    {
      id: "APP-DEMO-1004",
      name: "Rahul Jain",
      email: "rahul.jain@demo.mindfulphoto.in",
      phone: "+91 98765 20004",
      social: "@rahulframes",
      about: "Sample application to test the rejected application state.",
      submittedAt: "29 Nov 2026",
      status: "Rejected",
    },
  ];
  const savedApplications = JSON.parse(window.localStorage.getItem("mp_ambassador_applications_v1") || "[]") as SharedAmbassadorApplication[];
  const mergedApplications = [...savedApplications];
  applications.forEach((application) => {
    if (!mergedApplications.some((saved) => saved.id === application.id)) mergedApplications.push(application);
  });
  window.localStorage.setItem("mp_ambassador_applications_v1", JSON.stringify(mergedApplications));

  const reviews: ProductReview[] = [
    {
      id: "demo-review-1001",
      productId: "mp-albums-01",
      productName: "Studio Photo Album",
      author: "Aanya Rao",
      city: "Bengaluru",
      rating: 5,
      comment: "Beautiful finish and excellent print quality. The album feels premium.",
      date: "08 Dec 2026",
      verified: true,
    },
    {
      id: "demo-review-1002",
      productId: "mp-frames-01",
      productName: "Studio Photo Frame",
      author: "Rohan Iyer",
      city: "Chennai",
      rating: 4,
      comment: "The frame looks elegant and the packaging was secure.",
      date: "07 Dec 2026",
      verified: true,
    },
  ];
  putIfMissing("mp_reviews_v1", reviews);

  window.localStorage.setItem(SEEDED_KEY, "true");
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}
