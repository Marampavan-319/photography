import type { CustomerOrder, CustomerProfile, CartItem, UploadedCustomerPhoto, SupportTicket } from "@/types/store";
import { ORDER_STAGES } from "@/data/catalogue";
import { getApiBaseUrl } from "@/lib/apiClient";
import { clearAdminAuthSession, readStoredAdminAuthSession } from "@/lib/adminAuth";
import { clearManufacturerAuthSession, readStoredManufacturerAuthSession } from "@/lib/manufacturerAuth";
type Role = "customer" | "admin" | "manufacturer" | "ambassador";
export class ExpressApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ExpressApiError";
    this.status = status;
  }
}
async function expressApi<T>(path:string,init:RequestInit={},auth?:string):Promise<T>{const base=getApiBaseUrl();const response=await fetch(base+path,{...init,headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{}),...init.headers},cache:"no-store"});const text=await response.text();let payload:any=null;try{payload=text?JSON.parse(text):null}catch{payload=text}if(!response.ok)throw new ExpressApiError(payload?.error?.message||payload?.message||"API request failed ("+response.status+")",response.status);return (payload?.data??payload) as T;}
let ambassadorRef="";export function backendAmbassadorCode(){return ambassadorRef;}
type Session = { access_token:string; refresh_token:string; expires_at?:number; user:{id:string;email:string} };
const key="mp_backend_session_v2";
let cache: (CustomerOrder & {customerEmail:string;customerName:string;customerPhone:string})[]=[];
let profile:CustomerProfile|null=null;
let staffCache: {id:string;name:string;email:string;phone:string;password:string;active:boolean;createdAt:string}[]=[];
export interface BackendCustomerDirectoryItem { id:string; email:string; name:string; phone:string; city:string; active:boolean; createdAt:string; }
let customerCache: BackendCustomerDirectoryItem[] = [];
let customerTotal = 0;
export interface BackendAdminDashboard {
  orders: {
    total: number;
    unassigned: number;
    byStage: Record<number, number>;
    totalRevenue: number;
  };
  inventory: {
    totalSkus: number;
    activeSkus: number;
    lowStockSkus: number;
  };
  support: {
    total: number;
    open: number;
  };
}
let adminDashboardCache: BackendAdminDashboard | null = null;
export function backendAdminDashboard(){return adminDashboardCache;}
export async function refreshBackendAdminDashboard(): Promise<BackendAdminDashboard> {
  const token = getActiveAdminToken();
  if (!token) {
    adminDashboardCache = null;
    notify();
    throw new ExpressApiError("Admin sign-in required.", 401);
  }
  try {
    const data = await expressApi<BackendAdminDashboard>("/admin/dashboard", {}, token);
    adminDashboardCache = data;
    notify();
    return data;
  } catch (err) {
    adminDashboardCache = null;
    notify();
    if (err instanceof ExpressApiError && err.status === 401) {
      clearAdminAuthSession();
    }
    throw err;
  }
}
export function backendManufacturers(){return staffCache;}
export function backendCustomers(){return customerCache;}
export function backendCustomersTotal(){return customerTotal;}
function getActiveAdminToken(): string | null {
  const adminSession = readStoredAdminAuthSession();
  if (adminSession?.accessToken) return adminSession.accessToken;
  const legacy = read();
  if (role === "admin" && legacy?.access_token) return legacy.access_token;
  return null;
}
function getActiveManufacturerToken(): string | null {
  const mfgSession = readStoredManufacturerAuthSession();
  if (mfgSession?.accessToken) return mfgSession.accessToken;
  const legacy = read();
  if (role === "manufacturer" && legacy?.access_token) return legacy.access_token;
  return null;
}
export async function refreshBackendManufacturers(){
  const token = getActiveAdminToken();
  if (!token) {
    staffCache = [];
    notify();
    throw new ExpressApiError("Admin sign-in required.", 401);
  }
  try {
    const data = await expressApi<{ items: { id:string; name:string; email:string; phone:string; active:boolean; createdAt:string }[] }>("/admin/manufacturers", {}, token);
    staffCache = (data.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      email: item.email,
      phone: item.phone,
      password: "",
      active: Boolean(item.active),
      createdAt: item.createdAt || "",
    }));
    notify();
    return staffCache;
  } catch (err) {
    staffCache = [];
    notify();
    if (err instanceof ExpressApiError && err.status === 401) {
      clearAdminAuthSession();
    }
    throw err;
  }
}
export async function refreshBackendCustomers(limit = 20, offset = 0){
  const token = getActiveAdminToken();
  if (!token) {
    customerCache = [];
    customerTotal = 0;
    notify();
    throw new ExpressApiError("Admin sign-in required.", 401);
  }
  try {
    const qs = `?limit=${encodeURIComponent(String(limit))}&offset=${encodeURIComponent(String(offset))}`;
    const data = await expressApi<{ items: BackendCustomerDirectoryItem[]; total: number; limit: number; offset: number }>(`/admin/customers${qs}`, {}, token);
    customerCache = Array.isArray(data.items) ? data.items : [];
    customerTotal = typeof data.total === "number" ? data.total : customerCache.length;
    notify();
    return { items: customerCache, total: customerTotal, limit: data.limit ?? limit, offset: data.offset ?? offset };
  } catch (err) {
    customerCache = [];
    customerTotal = 0;
    notify();
    if (err instanceof ExpressApiError && err.status === 401) {
      clearAdminAuthSession();
    }
    throw err;
  }
}
let role:Role|null=null;
let refreshing:Promise<Session>|null=null;
function env(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL, token=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!token) throw Error("Supabase backend is not configured.");return {url,token};}
function read():Session|null { try{return JSON.parse(localStorage.getItem(key)||"null")}catch{return null} }
function save(s:Session){localStorage.setItem(key,JSON.stringify(s));}
async function request(path:string,init:RequestInit={},auth?:string){const {url,token}=env();const response=await fetch(url+path,{...init,headers:{apikey:token,...(auth?{Authorization:"Bearer "+auth}:{}),"Content-Type":"application/json",...init.headers},cache:"no-store"});const t=await response.text();let data;try{data=t?JSON.parse(t):null}catch{data=t}if(!response.ok)throw Error(data?.message||data?.msg||data?.error_description||"Backend request failed ("+response.status+")");return data;}
async function session():Promise<Session>{const s=read();if(!s)throw Error("Please sign in.");if(!s.expires_at||s.expires_at>Date.now()/1000+45)return s;if(!refreshing)refreshing=request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:s.refresh_token})}).then((x:Session)=>{save(x);return x}).finally(()=>{refreshing=null});return refreshing;}
async function db(path:string,init:RequestInit={}){return request("/rest/v1/"+path,init,(await session()).access_token);}
export function currentBackendRole(){return role;}
export function backendProfile(){return profile;}
export function backendOrders(){return cache;}
function notify(){window.dispatchEvent(new Event("mp-portal-data-updated"));}
export async function refreshBackendOrders(){const adminTok=getActiveAdminToken();const mfgTok=!adminTok?getActiveManufacturerToken():null;if(!adminTok&&!mfgTok&&role!=="admin"&&role!=="manufacturer"){cache=[];notify();return cache;}const s=(adminTok||mfgTok)?null:await session();const tok=adminTok||mfgTok||s!.access_token;const isAdmin=Boolean(adminTok)||role==="admin";const owner=adminTok?(readStoredAdminAuthSession()?.userId||""):mfgTok?(readStoredManufacturerAuthSession()?.userId||""):s!.user.id;const endpoint=isAdmin?"/admin/orders?page=1&limit=100":"/manufacturer/orders?page=1&limit=100";let data:{items:any[]};try{data=await expressApi<{items:any[]}>(endpoint,{},tok);}catch(err){if(err instanceof ExpressApiError&&err.status===401){if(isAdmin)clearAdminAuthSession();else clearManufacturerAuthSession();cache=[];notify();}throw err;}const next=await Promise.all(data.items.map(async(r:any)=>({id:r.id,orderNumber:r.orderNumber,customerId:r.customerId,customerName:r.customerName,customerEmail:r.customerEmail||"",customerPhone:r.customerPhone||"",manufacturerId:r.manufacturerId||null,date:new Date(r.createdAt).toLocaleDateString("en-GB"),status:ORDER_STAGES[r.stageIndex]||r.status,stageIndex:r.stageIndex,stageHistory:r.stageHistory,items:await Promise.all((r.items||[]).map(async(item:any)=>{const paths:string[]=Array.isArray(item.photos)?item.photos:[];let urls:Record<string,string>={};if(paths.length){const signEndpoint=isAdmin?"/admin/orders/"+r.id+"/photos/signed-urls":"/manufacturer/orders/"+r.id+"/photos/signed-urls";const signedRes=await expressApi<{items:{path:string;signedUrl:string|null}[]}>(signEndpoint,{method:"POST",body:JSON.stringify({paths,expiresIn:600})},tok).catch(()=>({items:[]}));for(const entry of signedRes.items){if(entry.signedUrl)urls[entry.path]=entry.signedUrl;}}return {...(item.raw||item),uploadedPhotos:paths.length?[{groupId:"stored",groupLabel:"Order photos",requiredCount:paths.length,photos:paths.map(p=>({dataUrl:urls[p]||"",fileName:p.split("/").pop()||"photo",fileSize:0,mimeType:"image/jpeg"}))}]:[]};})),subtotal:r.subtotal,gst:r.gst,total:r.total,paymentMethod:"Demo (no payment collected)",paymentStatus:r.paymentStatus,deliveryAddress:r.deliveryAddress,deliveryNotes:r.deliveryNotes,estimatedDispatch:"4-5 business days"})));if(!owner||read()?.user.id===owner||readStoredAdminAuthSession()?.userId===owner||readStoredManufacturerAuthSession()?.userId===owner){cache=next;notify();}return cache;}
export async function backendSignOut(remote=true){const s=read();if(remote&&s){try{await request("/auth/v1/logout",{method:"POST"},s.access_token)}catch{}}localStorage.removeItem(key);cache=[];staffCache=[];customerCache=[];customerTotal=0;adminDashboardCache=null;movements=[];supportCache=[];profile=null;role=null;ambassadorRef="";notify();}
export type CheckoutLine={sku:string;qty:number;photos:string[];googleDriveLink?:string;monogram?:string};
export async function backendAssignOrder(id:string,manufacturerId:string|null){const token=getActiveAdminToken();if(!token)throw new ExpressApiError("Admin sign-in required.",401);try{await expressApi("/admin/orders/"+id+"/assign",{method:"PATCH",body:JSON.stringify({manufacturerId})},token);return (await refreshBackendOrders()).find(o=>o.id===id);}catch(err){if(err instanceof ExpressApiError&&err.status===401)clearAdminAuthSession();throw err;}}
export async function backendUpdateOrder(id:string,expected:number,target:number,reason?:string,payment?:string){const adminTok=getActiveAdminToken();const mfgTok=!adminTok?getActiveManufacturerToken():null;if(adminTok||role==="admin"){const tok=adminTok||(await session()).access_token;try{await expressApi("/admin/orders/"+id,{method:"PATCH",body:JSON.stringify(payment?{paymentStatus:payment}:{expectedStage:expected,targetStage:target,reason:reason||null})},tok);}catch(err){if(err instanceof ExpressApiError&&err.status===401)clearAdminAuthSession();throw err;}}else if(mfgTok||role==="manufacturer"){const tok=mfgTok||(await session()).access_token;try{await expressApi("/manufacturer/orders/"+id+"/stage",{method:"PATCH",body:JSON.stringify({expectedStage:expected,targetStage:target,reason:reason||null})},tok);}catch(err){if(err instanceof ExpressApiError&&err.status===401)clearManufacturerAuthSession();throw err;}}else{throw new ExpressApiError("Staff sign-in required to update orders.",401);}return (await refreshBackendOrders()).find(o=>o.id===id);}


export async function backendCreateManufacturer(input:{name:string;email:string;phone?:string;password:string}){
  const token = getActiveAdminToken();
  if (!token) throw new ExpressApiError("Admin sign-in required.", 401);
  try {
    const data = await expressApi<{ account: { id:string; name:string; email:string; phone:string; active:boolean; createdAt:string } }>(
      "/admin/manufacturers",
      { method: "POST", body: JSON.stringify(input) },
      token
    );
    await refreshBackendManufacturers().catch(() => undefined);
    return data.account;
  } catch (err) {
    if (err instanceof ExpressApiError && err.status === 401) {
      clearAdminAuthSession();
    }
    throw err;
  }
}


let inventory:{sku:string;product_id:string;stock:number;active:boolean}[]=[];let movements:{id:string;productId:string;change:number;previousQuantity:number;newQuantity:number;reason:string;createdAt:string;actor?:string}[]=[];
export function backendInventory(){return inventory;}
export function backendMovements(){return movements;}
export async function refreshBackendInventory(){const adminTok=getActiveAdminToken();const mfgTok=!adminTok?getActiveManufacturerToken():null;if(adminTok||mfgTok||role==="admin"||role==="manufacturer"){const tok=adminTok||mfgTok||(await session()).access_token;const isAdmin=Boolean(adminTok)||role==="admin";try{const invData=await expressApi<{items:{sku:string;productId:string;stock:number;active:boolean}[]}>(isAdmin?"/admin/inventory":"/manufacturer/inventory",{},tok);inventory=invData.items.map(i=>({sku:i.sku,product_id:i.productId,stock:i.stock,active:i.active}));if(isAdmin){const hist=await expressApi<{items:any[]}>("/admin/stock-history?page=1&limit=100",{},tok);movements=hist.items.map((m:any)=>({id:m.id,productId:m.sku,change:m.change,previousQuantity:m.previousQuantity,newQuantity:m.newQuantity,reason:m.reason,createdAt:m.createdAt,actor:"Staff"}));}else{movements=[];}notify();return;}catch(err){inventory=[];movements=[];notify();if(err instanceof ExpressApiError&&err.status===401){if(isAdmin)clearAdminAuthSession();else clearManufacturerAuthSession();}throw err;}}try{const invData=await expressApi<{items:{sku:string;productId:string;stock:number;active:boolean}[]}>("/catalogue/inventory",{});inventory=invData.items.map(i=>({sku:i.sku,product_id:i.productId,stock:i.stock,active:i.active}));movements=[];notify();}catch(err){inventory=[];movements=[];notify();throw err;}}
export async function backendStockUpdate(sku:string,delta:number|null,reason:string,active:boolean|null){const s=await session();const res=await expressApi<{movementId:string|null}>("/admin/inventory/"+encodeURIComponent(sku),{method:"PATCH",body:JSON.stringify({delta,reason,active})},s.access_token);await refreshBackendInventory();return movements.find(m=>m.id===res.movementId);}

let supportCache:(SupportTicket&{customerEmail:string;customerName:string})[]=[];
export function backendTickets(){return supportCache;}
export async function refreshBackendTickets(){const s=await session();if(role==="admin"||role==="manufacturer"){const data=await expressApi<{items:any[]}>(role==="admin"?"/admin/support?page=1&limit=100":"/manufacturer/support?page=1&limit=100",{},s.access_token);supportCache=data.items.map((r:any)=>({id:r.id,name:r.name,email:r.email,customerEmail:r.email,customerName:r.name,subject:r.subject,message:r.message,orderId:r.orderId,status:r.status,createdAt:r.createdAt}));notify();return;}supportCache=[];notify();}
export async function backendUpdateSupport(id:string,status:string){const adminTok=getActiveAdminToken();const mfgTok=!adminTok?getActiveManufacturerToken():null;if(adminTok||mfgTok||role==="admin"||role==="manufacturer"){const tok=adminTok||mfgTok||(await session()).access_token;const isAdmin=Boolean(adminTok)||role==="admin";await expressApi((isAdmin?"/admin/support/":"/manufacturer/support/")+id,{method:"PATCH",body:JSON.stringify({status})},tok);await refreshBackendTickets();return;}throw new ExpressApiError("Staff sign-in required to update support tickets.",401);}
export async function backendSetManufacturerActive(id:string,active:boolean){const s=await session();await expressApi("/admin/manufacturers/"+id+"/status",{method:"PATCH",body:JSON.stringify({active})},s.access_token);await refreshBackendManufacturers();}
