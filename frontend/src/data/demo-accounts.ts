/**
 * Frontend demo credentials.
 * These accounts are intentionally visible in source code for the demo.
 * Do not use these credentials or this authentication model in production.
 */

export type DemoCustomerAccount = {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  city: string;
  status: "Active" | "Inactive";
  registeredAt: string;
};

export type DemoPortalAccount = {
  id: string;
  name: string;
  email: string;
  password: string;
};

export const DEMO_CUSTOMER_ACCOUNTS: DemoCustomerAccount[] = [
  {
    id: "CUST-DEMO-001",
    name: "Aarav Sharma",
    email: "customer.one@mindful.demo",
    password: "Customer@123",
    phone: "+91 98765 10001",
    city: "Salem, Tamil Nadu",
    status: "Active",
    registeredAt: "01 Dec 2026",
  },
  {
    id: "CUST-DEMO-002",
    name: "Diya Nair",
    email: "customer.two@mindful.demo",
    password: "Customer@123",
    phone: "+91 98765 10002",
    city: "Coimbatore, Tamil Nadu",
    status: "Active",
    registeredAt: "03 Dec 2026",
  },
];

export const DEMO_AMBASSADOR_ACCOUNTS: (DemoPortalAccount & {
  referralCode: string;
  college: string;
  pincode: string;
})[] = [
  {
    id: "AMB-DEMO-001",
    name: "Ananya Rao",
    email: "ambassador.one@mindful.demo",
    password: "Ambassador@123",
    referralCode: "MINDFUL-ANANYA",
    college: "Salem Arts and Science College",
    pincode: "636001",
  },
  {
    id: "AMB-DEMO-002",
    name: "Rohan Kumar",
    email: "ambassador.two@mindful.demo",
    password: "Ambassador@123",
    referralCode: "MINDFUL-ROHAN",
    college: "Coimbatore Institute of Technology",
    pincode: "641014",
  },
];

export const DEMO_MANUFACTURER_ACCOUNTS: (DemoPortalAccount & {
  phone: string;
  active: boolean;
  createdAt: string;
})[] = [
  {
    id: "MFG-DEMO-001",
    name: "Mindful Photography Bindery & Print Lab",
    email: "manufacturer.one@mindful.demo",
    password: "Manufacturer@123",
    phone: "+91 98765 20001",
    active: true,
    createdAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "MFG-DEMO-002",
    name: "Mindful Photography Album Production",
    email: "manufacturer.two@mindful.demo",
    password: "Manufacturer@123",
    phone: "+91 98765 20002",
    active: true,
    createdAt: "2026-12-02T00:00:00.000Z",
  },
];

export const DEMO_ADMIN_ACCOUNTS: DemoPortalAccount[] = [
  {
    id: "ADMIN-DEMO-001",
    name: "Primary Administrator",
    email: "admin@mindful.demo",
    password: "Admin@123",
  },
  {
    id: "ADMIN-DEMO-002",
    name: "Operations Administrator",
    email: "operations.admin@mindful.demo",
    password: "Admin@123",
  },
];
