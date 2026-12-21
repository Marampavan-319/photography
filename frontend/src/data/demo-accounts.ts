/** Demo and hardcoded accounts have been removed. Real accounts must be created through the application. */
export type DemoCustomerAccount = { id: string; name: string; email: string; password: string; phone: string; city: string; status: "Active" | "Inactive"; registeredAt: string };
export type DemoPortalAccount = { id: string; name: string; email: string; password: string };
export const DEMO_CUSTOMER_ACCOUNTS: DemoCustomerAccount[] = [];
export const DEMO_AMBASSADOR_ACCOUNTS: (DemoPortalAccount & { referralCode: string; college: string; pincode: string })[] = [];
export const DEMO_MANUFACTURER_ACCOUNTS: (DemoPortalAccount & { phone: string; active: boolean; createdAt: string })[] = [];
export const DEMO_ADMIN_ACCOUNTS: DemoPortalAccount[] = [];
