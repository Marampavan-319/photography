// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS test harness intentionally transpiles and loads TypeScript modules.
const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript"),path=require("path"),Module=require("module");
const file=path.resolve(__dirname,"../src/lib/customer-page-data.ts");
const m=new Module(file,module);m._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
const {customerPageResources:r}=m.exports;
assert.deepEqual(r("/customer/auth",false),[]);
assert.deepEqual(r("/",false),["inventory"]);
assert.deepEqual(r("/",true),["inventory","avatar"]);
assert.deepEqual(r("/products/album",true),["inventory","cart","avatar"]);
assert.deepEqual(r("/combos/family",true),["inventory","cart","avatar"]);
assert.deepEqual(r("/cart",true),["inventory","cart","avatar"]);
assert.deepEqual(r("/checkout",true),["inventory","cart","avatar"]);
assert.deepEqual(r("/profile",true),["avatar"]);
assert.deepEqual(r("/support",true),["avatar","tickets"]);
assert.deepEqual(r("/apply-ambassador",true),["avatar","applications"]);
assert.deepEqual(r("/wishlist",true),["inventory","cart","avatar"]);
assert.deepEqual(r("/admin/dashboard",true),[]);
assert.deepEqual(r("/manufacturer/dashboard",true),[]);
assert.deepEqual(r("/ambassador/dashboard",true),[]);
console.log("PASS: customer route resource policy");

const {CUSTOMER_CACHE_MS:C,CUSTOMER_POLL_MS:P,customerPollingDue:due}=m.exports;
assert.equal(C.inventory,30000);
assert.equal(C.orders,60000);
assert.equal(C.cart,30000);
assert.equal(P.inventory,60000);
assert.equal(P.tickets,120000);
assert.equal(P.applications,120000);
assert.equal(due(undefined,1000,60000,false),false);
assert.equal(due(1000,60999,60000,true),false);
assert.equal(due(1000,61000,60000,true),true);
console.log("PASS: polling intervals and hidden-tab gating");

const {customerPurchaseReadiness:ready,customerPurchaseLabel:label}=m.exports;
const base={inventory:"ready",cart:"ready",avatar:"idle",orders:"idle",tickets:"idle",applications:"idle"};
assert.equal(ready(false,true,base),"session");assert.equal(ready(true,true,{...base,inventory:"loading"}),"inventory-loading");assert.equal(ready(true,true,{...base,cart:"loading"}),"cart-loading");assert.equal(ready(true,true,{...base,cart:"error"}),"cart-error");assert.equal(ready(true,true,base),"ready");assert.equal(ready(true,false,{...base,cart:"idle"}),"ready");assert.equal(label("inventory-loading"),"Checking availability...");console.log("PASS: customer purchase readiness and honest loading states");
