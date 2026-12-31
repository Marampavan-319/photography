const assert = require("assert");
const fs = require("fs");
const path = require("path");

const backendV2Path = path.join(__dirname, "../src/lib/backend-v2.ts");
const ambassadorApiPath = path.join(__dirname, "../src/lib/ambassador-api.ts");
const sessionHookPath = path.join(__dirname, "../src/hooks/useAmbassadorSession.ts");
const storeContextPath = path.join(__dirname, "../src/context/StoreContext.tsx");

const backendV2 = fs.readFileSync(backendV2Path, "utf8");
const ambassadorApi = fs.readFileSync(ambassadorApiPath, "utf8");
const sessionHook = fs.readFileSync(sessionHookPath, "utf8");
const storeContext = fs.readFileSync(storeContextPath, "utf8");

// 1. Verify route and section-specific resource resolution in backend-v2.ts
assert(
  backendV2.includes("export function resolveAmbassadorResourceKey("),
  "backend-v2.ts must export resolveAmbassadorResourceKey"
);
assert(
  backendV2.includes("refreshAmbassadorPage(pathname: string, section?: string)"),
  "refreshAmbassadorPage must accept optional section parameter"
);
assert(
  backendV2.includes('target === "showcase" || target === "notifications"') &&
    backendV2.includes("60000") &&
    backendV2.includes("120000") &&
    backendV2.includes("300000"),
  "refreshAmbassadorPage must enforce 60s/120s/300s freshness policies"
);

// 2. Verify StoreContext reacts to section changes and hidden-tab gating
assert(
  storeContext.includes("mp-ambassador-section-change"),
  "StoreContext must listen to mp-ambassador-section-change"
);
assert(
  storeContext.includes('document.visibilityState==="hidden"'),
  "StoreContext must pause polling when tab is hidden"
);

// 3. Verify centralized session restoration hook
assert(
  sessionHook.includes("deduplicatedRestoreBackend") &&
    sessionHook.includes("sharedRestorePromise"),
  "useAmbassadorSession must deduplicate concurrent restoreBackend calls"
);
assert(
  sessionHook.includes('"restoring"') &&
    sessionHook.includes('"authenticated"') &&
    sessionHook.includes('"unauthenticated"') &&
    sessionHook.includes('"error"'),
  "useAmbassadorSession must distinguish restoring, authenticated, unauthenticated, and error states"
);
assert(
  sessionHook.includes("mp-session-ended") &&
    sessionHook.includes("mp-account-access-revoked"),
  "useAmbassadorSession must handle session end and account revocation"
);

// 4. Verify ambassador-api.ts does not use staff-only functions or fabricate data
assert(
  !ambassadorApi.includes("backendCustomerDirectory(") &&
    !ambassadorApi.includes("listManufacturerOrders("),
  "ambassador-api.ts must not call staff-only functions"
);
assert(
  ambassadorApi.includes('status: "unavailable"'),
  "ambassador-api.ts must return structured unavailable state when RPCs are missing"
);
assert(
  ambassadorApi.includes("inFlightPayoutRequests"),
  "ambassador-api.ts must guard against duplicate payout submissions"
);

console.log("PASS: ambassador-portal.test.cjs (session, section-specific loading, caching, and API adapter contracts)");
