export type AmbassadorResourceState<T> =
  | { status: "idle" | "loading"; data: T | null; error: string | null }
  | { status: "ready"; data: T; error: null }
  | { status: "unavailable"; data: T | null; error: string }
  | { status: "error"; data: T | null; error: string };

export interface AmbassadorReferredCustomer {
  id: string;
  name: string;
  email: string;
  city: string;
  registeredAt: string;
  orderCount: number;
  totalSpent: number;
}

export interface AmbassadorReferredOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  totalAmount: number;
  commissionAmount: number;
  commissionStatus: "pending" | "earned" | "paid" | "reversed" | "requested";
  createdAt: string;
}

export interface AmbassadorCommissionBreakdown {
  pending: number;
  earned: number;
  paid: number;
  reversed: number;
  requested: number;
  commissionRate: number;
}

export interface AmbassadorPayoutRecord {
  id: string;
  amount: number;
  status: "requested" | "processing" | "paid" | "rejected";
  requestedAt: string;
  processedAt: string | null;
  reference: string | null;
}

export interface AmbassadorReferralSummary {
  referralCode: string;
  referredCustomersCount: number;
  referredOrdersCount: number;
  totalReferralRevenue: number;
}

/**
 * Ambassador-specific API adapters.
 *
 * Note: The live Supabase schema currently restricts `photo_profiles` and
 * `photo_v2_orders` to staff/owner roles and `photo_referral_orders` has no
 * ambassador-accessible RPCs yet. These adapters never call staff-only
 * endpoints (`backendCustomerDirectory`, `listManufacturerOrders`) and never
 * fabricate data when backend capabilities are unavailable.
 */
export async function fetchAmbassadorReferralSummary(
  referralCode: string | null | undefined,
): Promise<AmbassadorResourceState<AmbassadorReferralSummary>> {
  if (!referralCode) {
    return {
      status: "unavailable",
      data: null,
      error: "No referral code assigned to this ambassador account.",
    };
  }
  return {
    status: "unavailable",
    data: null,
    error:
      "Ambassador referral summary RPC is not yet available in the database.",
  };
}

export async function fetchAmbassadorReferredCustomers(): Promise<
  AmbassadorResourceState<AmbassadorReferredCustomer[]>
> {
  return {
    status: "unavailable",
    data: null,
    error:
      "Authorized ambassador customer directory RPC is not yet available in the database.",
  };
}

export async function fetchAmbassadorReferredOrders(): Promise<
  AmbassadorResourceState<AmbassadorReferredOrder[]>
> {
  return {
    status: "unavailable",
    data: null,
    error:
      "Authorized ambassador referred orders RPC is not yet available in the database.",
  };
}

export async function fetchAmbassadorCommissionBreakdown(): Promise<
  AmbassadorResourceState<AmbassadorCommissionBreakdown>
> {
  return {
    status: "unavailable",
    data: null,
    error:
      "Authorized ambassador commission ledger RPC is not yet available in the database.",
  };
}

export async function fetchAmbassadorPayoutRecords(): Promise<
  AmbassadorResourceState<AmbassadorPayoutRecord[]>
> {
  return {
    status: "unavailable",
    data: null,
    error:
      "Authorized ambassador payout records RPC is not yet available in the database.",
  };
}

const inFlightPayoutRequests = new Set<string>();

export async function submitAmbassadorPayoutRequest(
  ambassadorId: string,
  amount: number,
): Promise<{ ok: false; error: string }> {
  const key = `${ambassadorId}:${amount}`;
  if (inFlightPayoutRequests.has(key)) {
    return {
      ok: false,
      error: "A payout request is already being submitted. Please wait.",
    };
  }
  inFlightPayoutRequests.add(key);
  try {
    return {
      ok: false,
      error:
        "Persistent payout submission RPC is not yet available in the database.",
    };
  } finally {
    inFlightPayoutRequests.delete(key);
  }
}
