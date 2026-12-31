import { backendAmbassadorData, backendAmbassadorRequestPayout, backendProfile, currentBackendRole, type AmbassadorDataResource } from "@/lib/backend-v2";

export type AmbassadorResourceState<T> =
  | { status: "idle" | "loading"; data: T | null; error: string | null }
  | { status: "ready"; data: T; error: null }
  | { status: "unavailable"; data: T | null; error: string }
  | { status: "error"; data: T | null; error: string };
export interface AmbassadorReferredCustomer { id:string; name:string; email:string; city:string; registeredAt:string; orderCount:number; totalSpent:number }
export interface AmbassadorReferredOrder { id:string; orderNumber:string; customerName:string; status:string; totalAmount:number; commissionAmount:number; commissionStatus:"pending"|"earned"|"paid"|"reversed"|"requested"; createdAt:string; paymentStatus:string; customerId:string }
export interface AmbassadorCommissionBreakdown { pending:number; earned:number; paid:number; reversed:number; requested:number; commissionRate:number; availableBalance:number; balanceDeficit:number }
export interface AmbassadorPayoutRecord { id:string; amount:number; status:"requested"|"processing"|"paid"|"rejected"; requestedAt:string; processedAt:string|null; reference:string|null }
export interface AmbassadorReferralSummary { referralCode:string; referredCustomersCount:number; referredOrdersCount:number; totalReferralRevenue:number }
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const strings=(v:Record<string,unknown>,...keys:string[])=>keys.every(k=>typeof v[k]==="string");
const numbers=(v:Record<string,unknown>,...keys:string[])=>keys.every(k=>typeof v[k]==="number"&&Number.isFinite(v[k]));
const customer=(v:unknown):v is AmbassadorReferredCustomer=>obj(v)&&strings(v,"id","name","email","registeredAt")&&(v.city===null||typeof v.city==="string")&&numbers(v,"orderCount","totalSpent");
const order=(v:unknown):v is AmbassadorReferredOrder=>obj(v)&&strings(v,"id","orderNumber","customerName","status","createdAt","paymentStatus","customerId")&&numbers(v,"totalAmount","commissionAmount")&&["pending","earned","paid","reversed","requested"].includes(String(v.commissionStatus));
const payout=(v:unknown):v is AmbassadorPayoutRecord=>obj(v)&&strings(v,"id","requestedAt")&&numbers(v,"amount")&&["requested","processing","paid","rejected"].includes(String(v.status))&&(v.processedAt===null||typeof v.processedAt==="string")&&(v.reference===null||typeof v.reference==="string");
const summary=(v:unknown):v is AmbassadorReferralSummary=>obj(v)&&strings(v,"referralCode")&&numbers(v,"referredCustomersCount","referredOrdersCount","totalReferralRevenue");
const commission=(v:unknown):v is AmbassadorCommissionBreakdown=>obj(v)&&numbers(v,"pending","earned","paid","reversed","requested","commissionRate","availableBalance","balanceDeficit");
function arrayOf<T>(validate:(v:unknown)=>v is T){return (v:unknown):v is T[]=>Array.isArray(v)&&v.every(validate);}
async function read<T>(resource:AmbassadorDataResource,validate:(v:unknown)=>v is T,force=false):Promise<AmbassadorResourceState<T>>{
 try{const data=await backendAmbassadorData(resource,force);if(!validate(data))throw Error("Unexpected ambassador data response.");return {status:"ready",data,error:null};}
 catch(error){const message=error instanceof Error?error.message:"Could not load Ambassador data.";return {status:"error",data:null,error:message};}
}
export async function fetchAmbassadorReferralSummary(referralCode:string|null|undefined,force=false):Promise<AmbassadorResourceState<AmbassadorReferralSummary>>{
 if(!referralCode)return {status: "unavailable",data:null,error:"No referral code assigned to this ambassador account."};
 const result=await read("summary",summary,force);
 if(result.status==="ready"&&result.data.referralCode!==referralCode)return {status:"error",data:null,error:"Referral identity did not match the authenticated account."};
 return result;
}
export const fetchAmbassadorReferredCustomers=(force=false)=>read("customers",arrayOf(customer),force);
export const fetchAmbassadorReferredOrders=(force=false)=>read("orders",arrayOf(order),force);
export const fetchAmbassadorCommissionBreakdown=(force=false)=>read("commissions",commission,force);
export const fetchAmbassadorPayoutRecords=(force=false)=>read("payouts",arrayOf(payout),force);

const inFlightPayoutRequests = new Set<string>();
export async function submitAmbassadorPayoutRequest(ambassadorId:string,amount:number):Promise<{ok:true;payout:AmbassadorPayoutRecord}|{ok:false;error:string}>{
 if(currentBackendRole()!=="ambassador"||backendProfile()?.id!==ambassadorId)return {ok:false,error:"Ambassador sign-in required."};
 if(!Number.isSafeInteger(amount)||amount<=0)return {ok:false,error:"No available commission to request."};
 const key=`mp-ambassador-payout-request:${ambassadorId}`;
 for(let i=sessionStorage.length-1;i>=0;i--){const old=sessionStorage.key(i);if(old?.startsWith(key+":")){if(!sessionStorage.getItem(key)&&old===key+":"+amount){const existing=sessionStorage.getItem(old);if(existing)sessionStorage.setItem(key,existing);}sessionStorage.removeItem(old);}}
 if(inFlightPayoutRequests.has(key))return {ok:false,error:"A payout request is already being submitted. Please wait."};
 inFlightPayoutRequests.add(key);
 try{
  const requestId=sessionStorage.getItem(key)||crypto.randomUUID();sessionStorage.setItem(key,requestId);
  const result=await backendAmbassadorRequestPayout(requestId,amount);
  if(!payout(result))throw Error("Payout response could not be verified. Retry the same request.");
  if(result.amount!==amount){sessionStorage.removeItem(key);throw Error("A previous payout was recorded. Refresh your balance before requesting another payout.");}
  sessionStorage.removeItem(key);
  return {ok:true,payout:result};
 }catch(error){return {ok:false,error:error instanceof Error?error.message:"Payout request failed."};}
 finally{inFlightPayoutRequests.delete(key);}
}
