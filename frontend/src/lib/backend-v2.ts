import { signedMediaRef,validPrivateMediaRef,type PrivateMediaRef } from "@/lib/private-media";
import type {AdminPost,AdminPostImage} from "@/lib/portal-data";
import { replaceCollegeNames } from "@/lib/college-catalogue";
import { CUSTOMER_CACHE_MS } from "@/lib/customer-page-data";
import type { AmbassadorApplication, CustomerOrder, CustomerProfile, SavedAddress, CartItem, UploadedCustomerPhoto, SupportTicket } from "@/types/store";
import { ORDER_STAGES } from "@/data/catalogue";
import { normalizeOrderStageEvents } from "@/lib/order-stage-progress";
import { normalizeSavedUpiIds } from "@/lib/customer-payments";
import { customerPersonalDetails } from "@/lib/customer-personal-details";
import type { ProductVariantMediaRow } from "@/lib/product-variant-media";
import { applyInventoryPricing, applyCatalogueMetadata, type CatalogueMetadataRow, type InventoryPriceRow } from "@/lib/catalogue-pricing";
type Role = "customer" | "admin" | "manufacturer" | "ambassador";
type ExtrasRow={college?:string|null;pincode?:string|null;social_links?:unknown;bio?:string|null};
type CheckoutSubmission={groupId:string;photos:string[];googleDriveLink?:string};
type DbOrderItem=CustomerOrder["items"][number]&{photos?:string[];submissions?:CheckoutSubmission[]};
type DbOrderRow={id:string;customer_id:string;manufacturer_id:string|null;customer_name:string;customer_email:string;customer_phone:string;created_at:string;stage:number;order_status?:string;photo_retention_due_at?:string|null;photo_retention_expired_at?:string|null;photo_retention_count?:number;stage_history:Record<number,string>;stage_events?:unknown;items:DbOrderItem[];subtotal:number;gst:number;payment_status:CustomerOrder["paymentStatus"];payment_status_updated_at?:string|null;test_payment_method?:string|null;estimated_dispatch?:string;delivery_address:string;delivery_notes:string};
type DbPostImage=AdminPostImage&{storagePath?:string};
type DbPost={id:string;post_type:AdminPost["postType"];title:string;caption:string;images:DbPostImage[];college:string;created_at:string};
type DbRecipient={post_id:string;ambassador_id:string;ambassador_name:string};
type DbStockMovement={id:string;sku:string;change:number;previous_quantity:number;new_quantity:number;reason:string;created_at:string};
type DbSupport={id:string;name:string;email:string;subject:string;message:string;order_id:string;status:SupportTicket["status"];created_at:string};
type DbApplication={id:string;customer_id:string;full_name:string;phone:string;college?:string|null;pincode?:string|null;social:string;reason:string;experience?:string|null;status:AmbassadorApplication["status"];created_at:string;reviewed_at?:string|null;review_notes?:string|null};

let ambassadorRef="";export function backendAmbassadorCode(){return ambassadorRef;}
type PortalVerification={role:Role;profile:{id:string;email:string;name:string;phone:string;city:string;active:boolean;created_at:string;avatar_path?:string|null;address?:string|null};ambassador?:({referral_code?:string}&ExtrasRow)|null};
type Session = { client_session_id?:string; session_handle:string; expires_at?:number; user:{id:string;email:string};verification?:PortalVerification };
// A tab owns one active portal context. Persisted sessions are independent.
export function portalForPath(path:string):Role{
 for(const portal of ["admin","manufacturer","ambassador"] as const){
  if(path===("/"+portal)||path.startsWith("/"+portal+"/"))return portal;
 }
 return "customer";
}
function routePortal():Role{return typeof window!=="undefined"?portalForPath(window.location?.pathname||"/"):"customer";}
let activePortal:Role|null=null;
function portalKey(portal:Role){return "mp_backend_"+portal+"_session_v3";}
function contextPortal():Role{return activePortal??routePortal();}

// Called only at the portal boundary; switching context clears memory, not credentials.
export function selectBackendPortal(portal:Role){
 if(activePortal===portal)return;
 if(activePortal!==null)clearSessionCache("logout",false);
 activePortal=portal;
}

let cache: (CustomerOrder & {customerEmail:string;customerName:string;customerPhone:string})[]=[];
let profile:CustomerProfile|null=null;
let avatarPath:string|null=null;
let profileAddress="";
type AmbassadorExtras={college:string;pincode:string;social:string;bio:string};
const emptyExtras=():AmbassadorExtras=>({college:"",pincode:"",social:"",bio:""});
let ambassadorExtras=emptyExtras();
let applicationCache:AmbassadorApplication[]=[];
export type StaffAmbassadorRecord={id:string;name:string;email:string;username:string;phone:string;city:string;college:string;pincode:string;social:string;bio:string;referralCode:string;active:boolean;approvedAt:string;applicationId:string};
let ambassadorDirectory:StaffAmbassadorRecord[]=[];
let ambassadorDirectoryError="";let ambassadorDirectoryReady=false;
let ambassadorDirectoryRequest:Promise<void>|null=null;
export function backendAmbassadorDirectory(){return role==="admin"?ambassadorDirectory:[];}
export function backendAmbassadorDirectoryError(){return ambassadorDirectoryError;}
export function backendAmbassadorDirectoryReady(){return ambassadorDirectoryReady;}
export async function refreshBackendAmbassadorDirectory():Promise<void>{
 if(role!=="admin")return;
 if(ambassadorDirectoryRequest)return ambassadorDirectoryRequest;
 const auth=await session(),owner=auth.user.id,g=readGeneration;
 const run=async()=>{
  try{
   const response=await limitedFetch("/api/portal-session/staff?resource=ambassadors",{headers:{"X-MP-Session-Handle":auth.session_handle},cache:"no-store"},"staff");
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Ambassador directory unavailable.");
   if(g!==readGeneration||read()?.user.id!==owner)return;
   ambassadorDirectory=data.ambassadors;applicationCache=data.applications;ambassadorDirectoryError="";ambassadorDirectoryReady=true;
  }catch(error){if(g===readGeneration&&read()?.user.id===owner){ambassadorDirectoryError=(error as Error).message;}}
  finally{if(g===readGeneration&&read()?.user.id===owner)notify();}
 };
 const pending=run();ambassadorDirectoryRequest=pending;
 try{await pending;}finally{if(ambassadorDirectoryRequest===pending)ambassadorDirectoryRequest=null;}
}

let customerDirectory:CustomerProfile[]=[];
let directoryError="";let customerDirectoryReady=false;
let directoryRequest:Promise<void>|null=null;
export function backendCustomerDirectory(){return role==="admin"?customerDirectory:[];}
export function backendCustomerDirectoryError(){return directoryError;}
export function backendCustomerDirectoryReady(){return customerDirectoryReady;}
export async function refreshBackendCustomers():Promise<void>{
 if(role!=="admin")return;
 if(directoryRequest)return directoryRequest;
 const auth=await session(),owner=auth.user.id,g=readGeneration;
 const run=async()=>{
  try{
   const response=await limitedFetch("/api/portal-session/staff?resource=customers",{headers:{"X-MP-Session-Handle":auth.session_handle},cache:"no-store"},"staff");
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Customer directory unavailable.");
   if(g!==readGeneration||read()?.user.id!==owner)return;
   customerDirectory=data.customers;directoryError="";customerDirectoryReady=true;
  }catch(error){if(g===readGeneration&&read()?.user.id===owner){directoryError=(error as Error).message;}}
  finally{if(g===readGeneration&&read()?.user.id===owner)notify();}
 };
 const pending=run();directoryRequest=pending;
 try{await pending;}finally{if(directoryRequest===pending)directoryRequest=null;}
}

export function backendProfileAddress(){return profileAddress;}
export function backendAmbassadorExtras(){return ambassadorExtras;}
export function backendApplications(){return applicationCache;}
function socialText(value:unknown):string{
 if(typeof value==="string")return value;
 if(Array.isArray(value))return value.filter(v=>typeof v==="string").join("\n");
 if(value&&typeof value==="object")return Object.values(value).filter(v=>typeof v==="string").join("\n");
 return "";
}
function readExtras(row:ExtrasRow):AmbassadorExtras{return {college:row.college||"",pincode:row.pincode||"",social:socialText(row.social_links),bio:row.bio||""};}

export function backendAvatarPath(){return avatarPath;}
async function avatarURL(path:string, owner:string):Promise<string>{
 if(!path.startsWith(owner+"/"))throw Error("Invalid avatar path.");
 const data=await request("/storage/v1/object/sign/profile-avatars/"+path,{method:"POST",body:JSON.stringify({expiresIn:3600})},(await session()).session_handle);
 return env().url+"/storage/v1"+data.signedURL;
}
export async function refreshBackendAvatar():Promise<string>{
 const owner=profile?.id,path=avatarPath,g=readGeneration;
 if(!owner||!path)return "";
 const url=await avatarURL(path,owner);
 if(g!==readGeneration||profile?.id!==owner||avatarPath!==path||read()?.user.id!==owner)return "";
 profile={...profile,avatarUrl:url};return url;
}

let manufacturerDirectoryError="";let manufacturerDirectoryReady=false;
export const backendManufacturerDirectoryInfo=()=>({ready:manufacturerDirectoryReady,error:manufacturerDirectoryError});
let staffCache: {id:string;name:string;email:string;phone:string;password:string;active:boolean;createdAt:string}[]=[];
export function backendManufacturers(){return staffCache;}
export function refreshBackendManufacturers(force=false){return sharedRead("manufacturers",loadBackendManufacturers,15000,force);}
async function loadBackendManufacturers(){const g=readGeneration;if(role!=="admin")return;const s=await session();const r=await limitedFetch("/api/portal-session/staff?resource=manufacturers",{headers:{"X-MP-Session-Handle":s.session_handle},cache:"no-store"},"staff");try{const data=await r.json();assertGeneration(g);if(!r.ok)throw Error(data.error||"Manufacturer directory unavailable.");staffCache=data.accounts;manufacturerDirectoryReady=true;manufacturerDirectoryError="";}catch(error){if(g===readGeneration){manufacturerDirectoryReady=false;manufacturerDirectoryError=(error as Error).message;}throw error;}finally{if(g===readGeneration)notify();}}
let role:Role|null=null;
const signed=new Map<string,{url:string,expires:number}>();
async function photoURL(path:string,failedUrl?:string){const found=signed.get(path);if(found&&found.expires>Date.now()&&found.url!==failedUrl)return found.url;if(found?.url===failedUrl)signed.delete(path);return sharedRead("photo:"+path,()=>signOrderPhoto(path));}
let photoSlots=0;
const photoQueue:Array<()=>void>=[];
async function signOrderPhoto(path:string){
 const g=readGeneration;
 if(photoSlots>=4)await new Promise<void>(resolve=>photoQueue.push(resolve));else photoSlots++;
 try{assertGeneration(g);const s=await session();assertGeneration(g);const data=await request("/storage/v1/object/sign/photo-order-images/"+path,{method:"POST",body:JSON.stringify({expiresIn:600})},s.session_handle);assertGeneration(g);if(typeof data?.signedURL!=="string"||!data.signedURL)throw Error("Photo link unavailable.");const {url}=env();const src=url+"/storage/v1"+data.signedURL;signed.set(path,{url:src,expires:Date.now()+540000});return src;}finally{const next=photoQueue.shift();if(next)next();else photoSlots--;}}
let refreshing:Promise<Session>|null=null;
// Coalesce concurrent reads within this browser session. Mutations are never automatically retried.
const pendingReads=new Map<string,Promise<unknown>>();
const lastReads=new Map<string,{at:number;value:unknown}>();
const cooldowns=new Map<string,number>();
let readGeneration=0;
function assertGeneration(g:number){if(g!==readGeneration)throw Error("Session changed.");}
let sessionOwner:string|null=null;
let sessionIdentity:string|null=null;

function sharedRead<T>(name:string,run:()=>Promise<T>,ttl=0,force=false):Promise<T>{
 const generation=readGeneration, key=generation+":"+(read()?.user.id||"guest")+":"+name;
 const pending=pendingReads.get(key) as Promise<T>|undefined;
 if(pending)return force?pending.catch(()=>{}).then(()=>{assertGeneration(generation);return sharedRead(name,run,ttl,true);}):pending;
 const cached=lastReads.get(key);
 if(!force&&cached&&Date.now()-cached.at<ttl)return Promise.resolve(cached.value as T);
 const work=Promise.resolve().then(()=>{assertGeneration(generation);return run();}).then(value=>{assertGeneration(generation);lastReads.set(key,{at:Date.now(),value});return value;});
 pendingReads.set(key,work);
 void work.finally(()=>{if(pendingReads.get(key)===work)pendingReads.delete(key);}).catch(()=>{});
 return work;
}
async function invalidateRead(name:string,g:number,owner:string){
 const key=g+":"+owner+":"+name;
 const pending=pendingReads.get(key);
 if(pending)await pending.catch(()=>{});
 if(g===readGeneration&&read()?.user.id===owner)lastReads.delete(key);
}
function rateGroup(path:string){return path.includes("/auth/v1/")?"auth":path.includes("/storage/v1/")?"storage":path.startsWith("/api/")?"staff":"data";}
async function limitedFetch(url:string,init:RequestInit={},group:string){
 const until=cooldowns.get(group)||0;
 if(Date.now()<until)throw Error("Too many requests. Please retry in "+Math.ceil((until-Date.now())/1000)+" seconds.");
 const response=await fetch(url,init);
 if(response.status===429){
  const header=response.headers.get("Retry-After");
  const seconds=header===null?NaN:Number(header);
  const delay=Number.isFinite(seconds)?seconds*1000:header?Date.parse(header)-Date.now():NaN;
  const wait=Math.max(1000,Number.isFinite(delay)?delay:30000);
  cooldowns.set(group,Math.max(cooldowns.get(group)||0,Date.now()+wait));
  throw Error("Too many requests. Please retry in "+Math.ceil(wait/1000)+" seconds.");
 }
 return response;
}

function env(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL, token=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!token) throw Error("Supabase backend is not configured.");return {url,token};}
const memorySessions=new Map<Role,Session>();
function signalKey(portal:Role=contextPortal()){return "mp_portal_session_signal_v4_"+portal;}
function read():Session|null{return memorySessions.get(contextPortal())||null;}
function validSession(value:unknown):value is Session {
  if(!value||typeof value!=="object")return false;
  const row=value as Record<string,unknown>,user=row.user;
  if(!user||typeof user!=="object")return false;
  const identity=user as Record<string,unknown>;
  return typeof row.session_handle==="string"&&!!row.session_handle&&typeof identity.id==="string"&&!!identity.id&&typeof identity.email==="string"&&typeof row.expires_at==="number"&&Number.isFinite(row.expires_at)&&typeof row.client_session_id==="string";
}
function identity(s:Session){return s.client_session_id||s.user.id;}
function announceSession(kind:"login"|"logout",portal:Role=contextPortal()){try{localStorage.setItem(signalKey(portal),kind+"-"+crypto.randomUUID());}catch{}}
function removeLegacySession(portal:Role=contextPortal()){try{localStorage.removeItem(portalKey(portal));}catch{}}
function save(s:Session){if(!validSession(s))throw Error("Invalid authentication response.");memorySessions.set(contextPortal(),s);sessionOwner=s.user.id;sessionIdentity=identity(s);}
async function portalSessionAction(action:"login"|"register"|"restore"|"logout",fields:Record<string,unknown>={},portal:Role=contextPortal()){
 const signal=AbortSignal.timeout(portal==="ambassador"&&action==="login"?55000:40000);let r:Response;try{r=await fetch("/api/portal-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({portal,action,...fields}),cache:"no-store",credentials:"same-origin",signal});}catch{if(signal.aborted&&signal.reason?.name==="TimeoutError")throw Error("Request timed out. Please check your connection and try again.");throw Error("Connection to the authentication service was interrupted. Please retry.");}
 const body=await r.json().catch(()=>({}));
 if(!r.ok)throw new BackendRequestError(body.error||"Session request failed.",r.status);
 return body;
}
class PortalAccessError extends Error {}
class BackendRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
function backendDataEndpoint(path:string,authenticated:boolean){return "/api/portal-session/data?path="+encodeURIComponent(path)+"&portal="+contextPortal()+"&auth="+(authenticated?"1":"0");}
async function request(path:string,init:RequestInit={},auth?:string){
 // Bound customer reads/identity requests; mutations are not given an ambiguous timeout or automatic retry here.
 const bounded=(contextPortal()==="customer"||contextPortal()==="ambassador"||contextPortal()==="manufacturer"||contextPortal()==="admin")&&(!init.method||init.method==="GET"||path.startsWith("/auth/v1/token?")||path==="/rest/v1/rpc/photo_verify_portal_v3"||path==="/rest/v1/rpc/photo_ambassador_data_v2");
 const signal=init.signal??(bounded?AbortSignal.timeout(15000):undefined);
 try {
  const response=await limitedFetch(backendDataEndpoint(path,!!auth),{...init,signal,headers:{"Content-Type":"application/json",...(auth?{"X-MP-Session-Handle":auth}:{}),...init.headers},credentials:"same-origin",cache:"no-store"},rateGroup(path));
  const t=await response.text();let data;try{data=t?JSON.parse(t):null}catch{data=t}
  if(!response.ok)throw new BackendRequestError(data?.message||data?.msg||data?.error_description||"Backend request failed ("+response.status+")",response.status);
  return data;
 }catch(error){if(bounded&&signal?.aborted&&signal.reason?.name==="TimeoutError")throw Error("Request timed out. Please check your connection and try again.");throw error;}
}
export async function fetchBackendProductVariantMedia(productId: string, signal?: AbortSignal): Promise<ProductVariantMediaRow[]> {
  const query = new URLSearchParams({
    select: "id,entity_id,variant_sku,bucket_name,storage_path,image_type,alt_text,is_primary,display_order,is_active",
    entity_id: "eq." + productId,
    variant_sku: "not.is.null",
    is_active: "eq.true",
    order: "is_primary.desc,display_order.asc,id.asc",
  });
  const media: ProductVariantMediaRow[] = [];
  const pageSize = 200;
  query.set("limit", String(pageSize));
  while (true) {
    query.set("offset", String(media.length));
    const result = await request("/rest/v1/photo_images?" + query.toString(), { signal });
    if (!Array.isArray(result)) throw Error("Product media unavailable");
    media.push(...result as ProductVariantMediaRow[]);
    if (result.length < pageSize) return media;
  }
}
function fresh(s:Session){return !!s.expires_at&&s.expires_at>Date.now()/1000+45;}
function sameSession(a:Session|null,b:Session){return !!a&&a.user.id===b.user.id&&identity(a)===identity(b);}
async function session():Promise<Session>{
 const original=read();if(!original)throw Error("Please sign in.");
 if(sessionOwner&&(original.user.id!==sessionOwner||identity(original)!==sessionIdentity))throw Error("Session changed.");
 if(fresh(original))return original;
 if(!refreshing){
  const g=readGeneration,portal=contextPortal();
  const refresh=async()=>{
   assertGeneration(g);const current=read();if(!sameSession(current,original))throw Error("Session changed.");
   if(fresh(current!))return current!;
   try{
    const next=await portalSessionAction("restore",{},portal);assertGeneration(g);
    if(!validSession(next)||!sameSession(next,current!)||!fresh(next))throw new PortalAccessError("Session changed. Please sign in.");
    save(next);if(next.verification)applyVerifiedSession(next,next.verification);return next;
   }catch(error){if((error instanceof PortalAccessError||error instanceof BackendRequestError&&[401,403].includes(error.status))&&g===readGeneration&&sameSession(read(),current!))await backendSignOut(false);throw error;}
  };
  const locks=typeof navigator!=="undefined"?navigator.locks:undefined;
  const work:Promise<Session>=locks?Promise.resolve(locks.request("mp-backend-refresh-"+portal,refresh)).then(value=>value):refresh();
  refreshing=work;void work.finally(()=>{if(refreshing===work)refreshing=null;}).catch(()=>{});
 }
 return refreshing;
}
// A data 401 is not enough to revoke a refreshable session. Ask the session gateway.
async function confirmSessionAfterData401(auth:Session,g:number){
 const portal=contextPortal();
 try{
  const next=await portalSessionAction("restore",{},portal);
  if(g!==readGeneration||!sameSession(read(),auth))return;
  if(!validSession(next)||!sameSession(next,auth)){
   memorySessions.delete(portal);clearSessionCache("login",false);
   window.dispatchEvent(new Event("mp-session-changed"));return;
  }
  save(next);if(next.verification)applyVerifiedSession(next,next.verification);
 }catch(error){
  if(g===readGeneration&&sameSession(read(),auth)&&error instanceof BackendRequestError&&[401,403].includes(error.status))await backendSignOut(false);
 }
}
async function db(path:string,init:RequestInit={}){
 const g=readGeneration,auth=await session();assertGeneration(g);
 try{const data=await request("/rest/v1/"+path,init,auth.session_handle);assertGeneration(g);if(!sameSession(read(),auth))throw Error("Session changed.");return data;}
 catch(error){if(error instanceof BackendRequestError&&error.status===401&&g===readGeneration&&sameSession(read(),auth)&&read()?.session_handle===auth.session_handle)await confirmSessionAfterData401(auth,g);throw error;}
}
export function currentBackendRole(){return role;}
export function backendProfile(){return profile;}
export function backendOrders(){return cache;}
function notify(){window.dispatchEvent(new Event("mp-portal-data-updated"));}
export function refreshBackendOrders(force=false){return sharedRead("orders",loadBackendOrders,(role==="customer")?CUSTOMER_CACHE_MS.orders:15000,force);}
async function loadBackendOrders(){const g=readGeneration;const owner=(await session()).user.id;assertGeneration(g);const rows=await db("photo_v2_orders?select=*&order=created_at.desc");assertGeneration(g);const eager=role==="admin";const next=await Promise.all(rows.map(async(r:DbOrderRow)=>({id:r.id,orderNumber:"MP-"+r.id.slice(0,8).toUpperCase(),customerId:r.customer_id,manufacturerId:r.manufacturer_id||undefined,customerName:r.customer_name,customerEmail:r.customer_email,customerPhone:r.customer_phone,date:new Date(r.created_at).toLocaleDateString("en-GB"),createdAt:r.created_at,photoRetentionDueAt:r.photo_retention_due_at??undefined,photoRetentionExpiredAt:r.photo_retention_expired_at??undefined,photoRetentionCount:r.photo_retention_count??0,lifecycleStatus:(r.order_status?.toLowerCase()==="cancelled"||r.order_status?.toLowerCase()==="canceled"?"Cancelled":r.order_status?.toLowerCase()==="returned"?"Returned":undefined) as CustomerOrder["lifecycleStatus"],status:ORDER_STAGES[r.stage],stageIndex:r.stage,stageHistory:r.stage_history,stageEvents:normalizeOrderStageEvents(r.stage_events),items:await Promise.all(r.items.map(async(item:DbOrderItem)=>({...item,uploadedPhotos:await Promise.all((item.submissions||[{groupId:"stored",photos:item.photos||[],googleDriveLink:item.googleDriveLink}]).map(async group=>({groupId:group.groupId,groupLabel:group.groupId,requiredCount:group.photos.length,googleDriveLink:group.googleDriveLink,photos:await Promise.all(group.photos.map(async(path:string)=>({backendPath:path,dataUrl:eager?await photoURL(path).catch(()=>""):"",fileName:path.split("/").pop()||"photo",fileSize:0,mimeType:"image/jpeg"})))})))}))),subtotal:r.subtotal,gst:r.gst,total:r.subtotal+r.gst,paymentMethod:r.test_payment_method?"Simulated: "+r.test_payment_method+" (no charge)":"Payment not collected online",paymentStatus:r.payment_status,paymentStatusUpdatedAt:r.payment_status_updated_at??undefined,deliveryAddress:r.delivery_address,deliveryNotes:r.delivery_notes,estimatedDispatch:r.estimated_dispatch??"Unavailable"})));if(g===readGeneration&&read()?.user.id===owner){cache=next;notify();}return cache;}
// Staff download only signs a photo belonging to an accessible order.
export async function backendStaffOrderPhotoUrl(path:string,failedUrl?:string):Promise<string>{
  if((role!=="manufacturer"&&role!=="admin")||!profile||read()?.user.id!==profile.id)throw Error("Staff sign-in required.");
  const g=readGeneration;
  const owns=cache.some(order=>order.items.some(item=>item.uploadedPhoto?.backendPath===path||item.uploadedPhotos?.some(group=>group.photos.some(photo=>photo.backendPath===path))));
  if(!owns)throw Error("Order photo unavailable.");
  const url=await photoURL(path,failedUrl);assertGeneration(g);return url;
}
// Customer order history keeps photo metadata, but does not sign any URLs.
export async function loadCustomerOrderPhotos(orderId:string):Promise<CustomerOrder["items"]>{
 const g=readGeneration;
 const owner=profile?.id;
 if(role!=="customer"||!owner||read()?.user.id!==owner)throw Error("Customer sign-in required.");
 const order=cache.find(o=>o.id===orderId&&o.customerId===owner);
 if(!order)throw Error("Order not available.");
 const restore=async(photo:UploadedCustomerPhoto):Promise<UploadedCustomerPhoto>=>{
  assertGeneration(g);
  if(!photo.backendPath)return photo;
  const dataUrl=await photoURL(photo.backendPath).catch(()=>"");
  assertGeneration(g);
  return {...photo,dataUrl};
 };
 const items=await Promise.all(order.items.map(async item=>({
  ...item,
  uploadedPhoto:item.uploadedPhoto?await restore(item.uploadedPhoto):undefined,
  uploadedPhotos:item.uploadedPhotos?await Promise.all(item.uploadedPhotos.map(async group=>({...group,photos:await Promise.all(group.photos.map(restore))}))):undefined,
 })));
 assertGeneration(g);
 if(role!=="customer"||read()?.user.id!==owner)throw Error("Session changed.");
 return items;
}
export function restoreBackend():Promise<Role|null>{
 if(activePortal===null)activePortal=routePortal();
 const g=readGeneration;
 return sharedRead("restore",loadBackendSession,10000).catch(async error=>{
  if(g===readGeneration && (error instanceof PortalAccessError || (error instanceof BackendRequestError && [401,403].includes(error.status))))await backendSignOut(false);
  throw error;
 });
}
// A login/restore response already carries the server-verified role and profile.
let verifiedAt=0;
function applyVerifiedSession(s:Session,result:PortalVerification):Role{
 const p=result?.profile,nextRole=result?.role;
 if(!p?.active||p.id!==s.user.id||nextRole!==contextPortal())throw new PortalAccessError("Session identity or portal access could not be verified.");
 const nextRef=result.ambassador?.referral_code||"",nextExtras=result.ambassador?readExtras(result.ambassador):emptyExtras();
 const previousAvatar=profile&&profile.id===p.id&&avatarPath===(p.avatar_path||null)?profile.avatarUrl:undefined;
 avatarPath=p.avatar_path||null;profileAddress=p.address||"";
 profile={id:p.id,email:p.email,name:p.name,phone:p.phone,city:p.city,status:"Active",registeredAt:p.created_at,avatarUrl:previousAvatar};
 role=nextRole;ambassadorRef=nextRef;ambassadorExtras=nextExtras;sessionOwner=s.user.id;verifiedAt=Date.now();
 return nextRole;
}
async function loadBackendSession():Promise<Role|null>{
 if(!read()){
  removeLegacySession();try{if(localStorage.getItem(signalKey())?.startsWith("logout-"))return null;}catch{}
  const g=readGeneration;
  try{const restored=await portalSessionAction("restore");assertGeneration(g);save(restored);if(restored.verification)return applyVerifiedSession(restored,restored.verification);}
  catch(error){if(error instanceof BackendRequestError&&[401,403].includes(error.status))return null;throw error;}
 }
 const g=readGeneration,s=await session();sessionOwner=s.user.id;sessionIdentity=identity(s);
 // Dashboard mount immediately after login must not repeat the completed role check.
 if(role===contextPortal()&&profile?.id===s.user.id&&verifiedAt&&Date.now()-verifiedAt<10000)return role;
 const result=await db("rpc/photo_verify_portal_v3",{method:"POST",body:JSON.stringify({p_portal:contextPortal()})});
 assertGeneration(g);return applyVerifiedSession(s,result);
}
export type AmbassadorDataResource = "summary" | "customers" | "orders" | "commissions" | "payouts";
export function backendAmbassadorData(resource: AmbassadorDataResource, force=false): Promise<unknown> {
 if(role!=="ambassador"||!profile||read()?.user.id!==profile.id)return Promise.reject(Error("Ambassador sign-in required."));
 const g=readGeneration;
 return sharedRead("ambassador-data:"+resource,async()=>{
  assertGeneration(g);
  const result:unknown=await db("rpc/photo_ambassador_data_v2",{method:"POST",body:JSON.stringify({p_resource:resource})});
  assertGeneration(g); return result;
 },resource==="summary"?60000:120000,force);
}
export type AdminPayoutRecord={id:string;ambassadorId:string;ambassadorName:string;referralCode:string;amount:number;status:"requested"|"processing"|"paid"|"rejected";requestedAt:string;processedAt:string|null;reference:string|null};
let adminPayouts:AdminPayoutRecord[]=[];let adminPayoutState:"idle"|"ready"|"error"="idle";let adminPayoutError="";
export const backendAdminPayouts=()=>role==="admin"?adminPayouts:[];
export const backendAdminPayoutInfo=()=>({state:adminPayoutState,error:adminPayoutError});
type BusinessNotification={id:string;recipient_id:string;recipient_role:"customer"|"ambassador";title:string;message:string;post_id:string|null;created_at:string;read_at:string|null};
type AuditRow={id:string;actor_id:string|null;actor_role:string;action:string;record_id:string;details:string;created_at:string;actor_name?:string};
let businessPosts:AdminPost[]=[];let businessNotifications:BusinessNotification[]=[];let businessAudit:AuditRow[]=[];
let adminRecentAudit:AuditRow[]=[];
export const backendBusinessPosts=()=>role==="admin"||role==="ambassador"?businessPosts:[];
export const backendBusinessNotifications=()=>role==="customer"||role==="ambassador"?businessNotifications:[];
export const backendBusinessAudit=()=>role==="admin"?businessAudit:[];
export const backendAdminRecentAudit=()=>role==="admin"?adminRecentAudit:[];
// Dashboard needs eight recent activity rows, not every post, order or account directory.
export function refreshBackendAdminRecentAudit(force=false){
 if(role!=="admin")return Promise.resolve();
 return sharedRead("admin-recent-audit",async()=>{
  const g=readGeneration;
  const rows:AuditRow[]=await db("photo_v2_audit_events?select=id,actor_id,actor_role,action,record_id,details,created_at&order=created_at.desc&limit=50");
  assertGeneration(g);
  if(!Array.isArray(rows))throw Error("Recent activity unavailable.");
  const recent=rows.filter(r=>!/^(CUST|AMB|MFG|ADMIN|APP)-DEMO-/i.test(r.record_id||"")&&!String(r.details||"").toLowerCase().includes("@mindful.demo")).slice(0,8);
  adminRecentAudit=recent;notify();
  const ids=[...new Set(recent.map(r=>r.actor_id).filter((id):id is string=>!!id&&/^[0-9a-f-]{36}$/i.test(id)))];
  if(!ids.length)return;
  // Fetch only names for the displayed audit actors, using the existing role/RLS-protected profile resource.
  try{
   const people:{id:string;name:string}[]=await db("photo_profiles?select=id,name&id=in.("+ids.join(",")+")");
   assertGeneration(g);if(!Array.isArray(people))return;
   const names=new Map(people.map(p=>[p.id,p.name]));
   adminRecentAudit=recent.map(r=>({...r,actor_name:r.actor_id?names.get(r.actor_id):undefined}));notify();
  }catch{/* The audit list remains available with its recorded actor role. */}
 },30000,force);
}
export function refreshBackendNotifications(force=false):Promise<void>{
 if(role!=="customer"&&role!=="ambassador")return Promise.resolve();
 return sharedRead("portal-notifications",async()=>{
  const g=readGeneration;const rows=await db("photo_v2_notifications?select=*&order=created_at.desc&limit=200");assertGeneration(g);businessNotifications=rows;notify();
 },30000,force);
}

async function campusImageUrl(path:string,token:string){const data=await request("/storage/v1/object/sign/photo-campus-posts/"+path,{method:"POST",body:JSON.stringify({expiresIn:600})},token);return env().url+"/storage/v1"+data.signedURL;}
export function refreshBackendBusiness(force=false):Promise<void>{
 if(!role||role==="manufacturer")return Promise.resolve();
 return sharedRead("business-data",async()=>{
  const g=readGeneration,auth=await session(),expected=role;assertGeneration(g);
  if(expected==="customer"||expected==="ambassador"){
   await refreshBackendNotifications(force);
  }
  if(expected==="admin"||expected==="ambassador"){
   const [posts,recipients]=await Promise.all([db("photo_v2_posts?select=*&order=created_at.desc&limit=100"),db("photo_v2_post_recipients?select=post_id,ambassador_id,ambassador_name")]);assertGeneration(g);
   const mapped=await Promise.all(posts.map(async(p:DbPost)=>{
    const rs=recipients.filter((r:DbRecipient)=>r.post_id===p.id);
    const images=await Promise.all((p.images||[]).map(async(i:DbPostImage)=>({id:i.id,title:i.title,source:i.source,storagePath:i.storagePath,url:i.storagePath?await campusImageUrl(i.storagePath,auth.session_handle).catch(()=> ""):i.url})));
    return {id:p.id,postType:p.post_type,title:p.title,caption:p.caption,images,college:p.college,ambassadorIds:rs.map((r:DbRecipient)=>r.ambassador_id),ambassadorNames:rs.map((r:DbRecipient)=>r.ambassador_name),status:"Published" as const,createdAt:p.created_at,publishedAt:p.created_at,createdBy:"Admin"};
   }));assertGeneration(g);businessPosts=mapped;
  }
  if(expected==="admin"){const rows=await db("photo_v2_audit_events?select=*&order=created_at.desc&limit=500");assertGeneration(g);businessAudit=rows;}
  notify();
 },30000,force);
}
export async function backendMarkNotificationsRead(id?:string){
 if(role!=="customer"&&role!=="ambassador")throw Error("Signed-in account required.");
 const unread=businessNotifications.filter(r=>!r.read_at&&(!id||r.id===id));if(!unread.length)return;
 const g=readGeneration,auth=await session();assertGeneration(g);
 const filter=id?"&id=eq."+encodeURIComponent(id):"";
 await request("/rest/v1/photo_v2_notifications?recipient_id=eq."+auth.user.id+"&read_at=is.null"+filter,{method:"PATCH",body:JSON.stringify({read_at:new Date().toISOString()})},auth.session_handle);
 assertGeneration(g);await refreshBackendBusiness(true);
}
export async function backendPublishCampusPost(input:{postType:"text"|"gallery";title:string;caption:string;college:string;images:AdminPostImage[];ambassadorIds?:string[]}){
 if(role!=="admin")throw Error("Admin access required.");const g=readGeneration,auth=await session();assertGeneration(g);const uploaded:string[]=[];
 try{
  const images=[];
  for(const item of input.images){
   if(item.url.startsWith("data:")||item.url.startsWith("blob:")){
    const blob=await (await fetch(item.url)).blob();if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||blob.size>5242880||!blob.size)throw Error("Choose JPEG, PNG or WebP images up to 5 MB.");
    const path=auth.user.id+"/"+crypto.randomUUID();
    const r=await fetch(backendDataEndpoint("/storage/v1/object/photo-campus-posts/"+path,true),{method:"POST",headers:{"Content-Type":blob.type,"X-MP-Session-Handle":auth.session_handle},body:blob,credentials:"same-origin"});
    if(!r.ok)throw Error("Could not upload campus post image.");uploaded.push(path);images.push({id:item.id,title:item.title,source:item.source,storagePath:path});
   }else{images.push({id:item.id,title:item.title,source:item.source,url:item.url});}
  }
  assertGeneration(g);
  const result=await db("rpc/photo_publish_post_v2",{method:"POST",body:JSON.stringify({p_type:input.postType,p_title:input.title,p_caption:input.caption,p_college:input.college,p_images:images,p_recipients:input.ambassadorIds||null})});
  assertGeneration(g);await refreshBackendBusiness(true);return result as {id:string;notificationCount:number};
 }catch(error){for(const path of uploaded)await request("/storage/v1/object/photo-campus-posts",{method:"DELETE",body:JSON.stringify({prefixes:[path]})},auth.session_handle).catch(()=>{});throw error;}
}

export function refreshBackendAdminPayouts(force=false){return sharedRead("admin-payouts",async()=>{
 if(role!=="admin"||!profile||read()?.user.id!==profile.id)throw Error("Admin access required.");const g=readGeneration;
 try{const rows=await db("rpc/photo_ambassador_admin_payouts_v2",{method:"POST",body:"{}"});assertGeneration(g);if(!Array.isArray(rows)||!rows.every(r=>typeof r.id==="string"&&typeof r.ambassadorId==="string"&&typeof r.amount==="number"&&["requested","processing","paid","rejected"].includes(r.status)))throw Error("Unexpected payout response.");adminPayouts=rows;adminPayoutState="ready";adminPayoutError="";notify();return rows as AdminPayoutRecord[];}catch(e){if(g===readGeneration){adminPayoutState="error";adminPayoutError=(e as Error).message;notify();}throw e;}
},15000,force);}
export async function resolveBackendAdminPayout(id:string,status:"processing"|"paid"|"rejected",reference?:string){if(role!=="admin"||!profile||read()?.user.id!==profile.id)throw Error("Admin access required.");if(status==="paid"&&!reference?.trim())throw Error("Payment reference required.");await db("rpc/photo_ambassador_admin_resolve_payout_v2",{method:"POST",body:JSON.stringify({p_id:id,p_status:status,p_reference:reference?.trim()||null})});await refreshBackendAdminPayouts(true);}
export async function backendAmbassadorRequestPayout(requestId:string,amount:number):Promise<unknown>{
 if(role!=="ambassador"||!profile||read()?.user.id!==profile.id)throw Error("Ambassador sign-in required.");
 if(!Number.isSafeInteger(amount)||amount<=0)throw Error("Invalid payout amount.");
 const g=readGeneration,owner=profile.id;
 const result:unknown=await db("rpc/photo_ambassador_request_payout_v2",{method:"POST",body:JSON.stringify({p_request:requestId,p_amount:amount})});
 assertGeneration(g);
 for(const resource of ["summary","commissions","payouts"])lastReads.delete(g+":"+owner+":ambassador-data:"+resource);
 return result;
}

// Ambassador routes only fetch data that their current UI can actually use.
export type AmbassadorPageSection =
  | "dashboard"
  | "customers"
  | "orders"
  | "commissions"
  | "notifications"
  | "profile"
  | "showcase"
  | "posts";

export function resolveAmbassadorResourceKey(pathname: string, section?: string): AmbassadorPageSection | null {
  if (pathname === "/ambassador/showcase" || pathname.startsWith("/ambassador/showcase/")) return "showcase";
  if (pathname.startsWith("/ambassador/posts/")) return "posts";
  if (pathname.startsWith("/ambassador/dashboard")) {
    if (
      section === "customers" ||
      section === "orders" ||
      section === "commissions" ||
      section === "notifications" ||
      section === "profile" ||
      section === "dashboard"
    ) {
      return section;
    }
    return "dashboard";
  }
  return null;
}

export function refreshAmbassadorPage(pathname: string, section?: string): Promise<void> {
  if (role !== "ambassador") return Promise.resolve();
  const g = readGeneration;
  const target = resolveAmbassadorResourceKey(pathname, section);
  if (!target) return Promise.resolve();
  const ttl =
    target === "showcase" || target === "notifications"
      ? 60000
      : target === "orders" || target === "customers" || target === "commissions"
      ? 120000
      : 300000;
  return sharedRead(
    `ambassador-page:${target}`,
    async () => {
      assertGeneration(g);
      if (target === "showcase") {
        await refreshBackendInventory();
      } else if (target === "dashboard" || target === "profile") {
        await Promise.all([refreshCustomerAvatarForAmbassador(),refreshBackendNotifications()]);
      }
      if(target==="notifications"||target==="posts")await refreshBackendBusiness();
      // customers, orders, commissions, notifications, and posts use
      // ambassador-specific adapters without calling staff-only endpoints.
      assertGeneration(g);
      notify();
    },
    ttl,
  );
}
function refreshCustomerAvatarForAmbassador(){
 return sharedRead("ambassador-avatar",refreshBackendAvatar,300000);
}
// Nonessential data is loaded by the authenticated portal after navigation.
export function hydratePartnerPortal():Promise<void>{
 const g=readGeneration,expected=role;
 if(!expected||expected==="customer"||expected==="ambassador")return Promise.resolve();
 return sharedRead("partner-hydration",async()=>{
  assertGeneration(g);
  const jobs:Promise<unknown>[]=[refreshBackendAvatar(),refreshBackendApplications(),refreshBackendOrders(),refreshBackendInventory(),refreshBackendTickets()];
  if(expected==="admin")jobs.push(refreshBackendManufacturers(),refreshBackendAdminPayouts(),refreshBackendBusiness(),refreshBackendAdminDashboardStats());
  if(expected==="admin")jobs.push(refreshBackendCustomers(),refreshBackendAmbassadorDirectory());
  await Promise.allSettled(jobs);assertGeneration(g);notify();
 },15000);
}

// Each resource has its own deduplicated read and freshness policy.
export function refreshCustomerAvatar():Promise<void>{
 return sharedRead("customer-avatar",async()=>{
  if(role!=="customer"||!profile||read()?.user.id!==profile.id)return;
  const g=readGeneration;
  await refreshBackendAvatar();
  if(g===readGeneration)notify();
 },300000);
}
// Never sign out an existing account just to attempt a new login. Replace only after success.
async function authenticatePortal(action:"login"|"register",fields:Record<string,unknown>,expected:Role){
 selectBackendPortal(expected);
 const g=readGeneration;
 const s=await portalSessionAction(action,fields,expected);
 assertGeneration(g);
 if(!validSession(s))throw Error("Invalid authentication response. Please retry.");
 // Only the successfully authenticated role is replaced, not any of the other portal cookies.
 clearSessionCache("login");
 memorySessions.delete(expected);
 const nextGeneration=readGeneration;
 try{
  save(s);
  if(s.verification)applyVerifiedSession(s,s.verification);
  else if(await restoreBackend()!==expected)throw new PortalAccessError("This account does not have "+expected+" access.");
  assertGeneration(nextGeneration);
  announceSession("login",expected);return profile!;
 }catch(error){
  if(nextGeneration===readGeneration&&(error instanceof PortalAccessError||(error instanceof BackendRequestError&&[401,403].includes(error.status))))await backendSignOut(false,"login");
  throw error;
 }
}
export async function backendSignIn(identifier:string,password:string,expected:Role){
 return authenticatePortal("login",{identifier,password},expected);
}
export async function backendSignInAmbassador(username:string,password:string){return backendSignIn(username,password,"ambassador");}
export async function backendRegister(email:string,password:string,name:string,phone:string,referralCode=""){
 return authenticatePortal("register",{identifier:email,password,name,phone,referralCode:referralCode.trim()},"customer");
}
function clearSessionCache(reason:"logout"|"login"="logout",emit=true){
 verifiedAt=0;
 readGeneration++;adminDashboardStats=null;adminRecentAudit=[];manufacturerDirectoryError="";manufacturerDirectoryReady=false;adminPayouts=[];businessPosts=[];businessNotifications=[];businessAudit=[];adminPayoutState="idle";adminPayoutError="";cartWrites=Promise.resolve();statusCheck=null;sessionOwner=null;sessionIdentity=null;refreshing=null;pendingReads.clear();lastReads.clear();cache=[];staffCache=[];movements=[];supportCache=[];cartPhotoPaths.clear();signed.clear();profile=null;avatarPath=null;profileAddress="";ambassadorExtras=emptyExtras();applicationCache=[];ambassadorDirectory=[];ambassadorDirectoryError="";ambassadorDirectoryReady=false;ambassadorDirectoryRequest=null;customerDirectory=[];directoryError="";customerDirectoryReady=false;directoryRequest=null;role=null;ambassadorRef="";notify();
 if(emit&&typeof window!=="undefined")window.dispatchEvent(new CustomEvent("mp-session-ended",{detail:{reason,portal:contextPortal()}}));
}
export async function backendSignOut(remote=true,reason:"logout"|"login"="logout"){
 const portal=contextPortal();memorySessions.delete(portal);removeLegacySession(portal);
 announceSession("logout",portal);clearSessionCache(reason);
 try{await portalSessionAction("logout",{remote},portal);}catch{/* Local session remains cleared; a new sign-in is required. */}
}
export function installBackendSessionSync(){
 const sync=(event:StorageEvent)=>{
  if(event.key==="mp_catalogue_updated_v1"){
   const path=window.location.pathname;
   if(path==="/"||/^\/(products|combos|cart|checkout|wishlist)(\/|$)/.test(path)||/^\/ambassador\/showcase(\/|$)/.test(path)||/^\/manufacturer\/products(\/|$)/.test(path)||/^\/admin\/dashboard\/(products|stock)(\/|$)/.test(path))void refreshBackendInventory(true).catch(()=>{});
   return;
  }
  if(event.key!==signalKey())return;
  if(event.newValue?.startsWith("login-")){
   memorySessions.delete(contextPortal());clearSessionCache("login",false);
   window.dispatchEvent(new Event("mp-session-changed"));
  }else if(event.newValue?.startsWith("logout-")){
   memorySessions.delete(contextPortal());clearSessionCache();
  }
 };
 window.addEventListener("storage",sync);return()=>window.removeEventListener("storage",sync);
}
export type CheckoutLine={sku:string;qty:number;photos:string[];googleDriveLink?:string;monogram?:string;submissions?:CheckoutSubmission[]};
export async function uploadBackendPhoto(dataUrl:string){const g=readGeneration,s=await session();assertGeneration(g);const blob=await (await fetch(dataUrl)).blob();assertGeneration(g);if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||blob.size>5242880)throw Error("Photo must be JPEG, PNG or WebP under 5 MB.");const path=s.user.id+"/"+crypto.randomUUID();const r=await limitedFetch(backendDataEndpoint("/storage/v1/object/photo-order-images/"+path,true),{method:"POST",headers:{"Content-Type":blob.type,"X-MP-Session-Handle":s.session_handle},body:blob,credentials:"same-origin"},"storage");if(!r.ok)throw Error("Photo upload failed.");assertGeneration(g);return path;}
export async function backendQuote(lines:{sku:string;qty:number}[]):Promise<{subtotal:number;gst:number;total:number;gstRate:number}>{return await db("rpc/photo_quote_v2",{method:"POST",body:JSON.stringify({p_lines:lines})});}
export async function backendCheckout(requestId:string,p:{customerName:string;customerPhone:string;deliveryAddress:string;deliveryNotes?:string;paymentMethod?:string},lines:CheckoutLine[]){const id=await db("rpc/photo_checkout_preview_v2",{method:"POST",body:JSON.stringify({p_request:requestId,p_name:p.customerName,p_phone:p.customerPhone,p_address:p.deliveryAddress,p_notes:p.deliveryNotes||"",p_lines:lines,p_method:p.paymentMethod||"UPI / QR (GPay, PhonePe, BHIM)"})});const all=await refreshBackendOrders(true);await refreshBackendInventory(true).catch(()=>{});const order=all.find(o=>o.id===id);if(!order)throw Error("Order saved; refresh to see your order.");return order;}
export async function backendAssignOrder(id:string,manufacturerId:string|null){if(role!=="admin"||!profile||read()?.user.id!==profile.id)throw Error("Admin access required.");await db("rpc/photo_order_assign_v2",{method:"POST",body:JSON.stringify({p_id:id,p_manufacturer_id:manufacturerId})});return (await refreshBackendOrders(true)).find(order=>order.id===id);}
export async function backendUpdateOrder(id:string,expected:number,target:number,reason?:string,payment?:string){await db("rpc/photo_order_update_v2",{method:"POST",body:JSON.stringify({p_id:id,p_expected:expected,p_target:target,p_reason:reason||null,p_payment:payment||null})});return (await refreshBackendOrders(true)).find(o=>o.id===id);}


export async function backendApproveAmbassadorApplication(input:{id:string;username:string;password:string;referralCode:string}){if(role!=="admin")throw Error("Admin access required.");const g=readGeneration,s=await session();assertGeneration(g);const r=await fetch("/api/portal-session/staff?resource=ambassadors",{method:"POST",headers:{"X-MP-Session-Handle":s.session_handle,"Content-Type":"application/json"},body:JSON.stringify(input)});const data=await r.json();if(!r.ok||!data.ok||!data.account)throw Error(data.error||"Approval failed.");assertGeneration(g);await Promise.all([refreshBackendAmbassadorDirectory(),refreshBackendColleges(true)]);return data.account as {id:string;name:string;email:string;username:string;referralCode:string};}
export async function backendRejectAmbassadorApplication(id:string,notes:string){if(role!=="admin")throw Error("Admin access required.");const g=readGeneration,s=await session();assertGeneration(g);const r=await fetch("/api/portal-session/staff?resource=ambassadors",{method:"PATCH",headers:{"X-MP-Session-Handle":s.session_handle,"Content-Type":"application/json"},body:JSON.stringify({id,decision:"Rejected",notes})});const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||"Application rejection failed.");assertGeneration(g);await refreshBackendAmbassadorDirectory();return data;}
export async function backendCreateManufacturer(input:{name:string;email:string;phone?:string;password:string}){const s=await session();const r=await fetch("/api/portal-session/staff?resource=manufacturers",{method:"POST",headers:{"X-MP-Session-Handle":s.session_handle,"Content-Type":"application/json"},body:JSON.stringify(input)});const data=await r.json();if(!r.ok)throw Error(data.error||"Cannot create manufacturer.");await refreshBackendManufacturers(true);return data.account;}


let inventory:InventoryPriceRow[]=[];
export type AdminDashboardStats={customers:number;orders:number;ambassadors:number;pendingApplications:number;products:number;combos:number;manufacturers:number;confirmedRevenue:number;pendingCustomerPayments:number;pendingAmbassadorPayouts:number;deliveredOrders:number;stockUnits:number;stockMovements:number};
let adminDashboardStats:AdminDashboardStats|null=null;
export const backendAdminDashboardStats=()=>role==="admin"?adminDashboardStats:null;
export function refreshBackendAdminDashboardStats(force=false){if(role!=="admin")return Promise.resolve();return sharedRead("admin-dashboard-stats",async()=>{const g=readGeneration;const result=await db("rpc/photo_admin_dashboard_stats_v2",{method:"POST",body:"{}"});assertGeneration(g);if(!result||typeof result.orders!=="number"||typeof result.confirmedRevenue!=="number")throw Error("Dashboard summary unavailable");adminDashboardStats=result as AdminDashboardStats;notify();},15000,force);}
export type AdminCommissionReport={summary:{pending:number;earned:number;paid:number;requested:number;availableBalance:number;reversed:number;commissionRate:number};customerCount:number;orders:{id:string;orderNumber:string;customerName:string;total:number;commission:number;status:string;paymentStatus:string;rate:number;createdAt:string}[]};
export async function backendAdminCommissionReport(id:string):Promise<AdminCommissionReport>{if(role!=="admin")throw Error("Admin access required");return await db("rpc/photo_admin_commission_report_v2",{method:"POST",body:JSON.stringify({p_ambassador:id})}) as AdminCommissionReport;}
export async function backendSaveCatalogueMetadata(id:string,changes:Record<string,unknown>){if(role!=="admin")throw Error("Admin access required");await db("rpc/photo_admin_catalogue_metadata_v2",{method:"POST",body:JSON.stringify({p_id:id,p_changes:changes})});try{window.localStorage.setItem("mp_catalogue_updated_v1",String(Date.now()));}catch{/* Shared database metadata remains authoritative. */}await refreshBackendInventory(true);}let movements:{id:string;productId:string;change:number;previousQuantity:number;newQuantity:number;reason:string;createdAt:string;actor?:string}[]=[];
export function refreshBackendColleges(force=false){return sharedRead("college-catalogue",async()=>{const rows=await request("/rest/v1/photo_v2_colleges?select=name&active=eq.true&order=name.asc");if(!Array.isArray(rows)||!rows.every(r=>typeof r.name==="string"))throw Error("College list unavailable");replaceCollegeNames(rows.map(r=>r.name));notify();},300000,force);}
export function backendInventory(){return inventory;}
export function backendMovements(){return movements;}
export function refreshBackendInventory(force=false){return sharedRead("inventory",loadBackendInventory,(role==="customer"||!role)?CUSTOMER_CACHE_MS.inventory:15000,force);}
async function loadBackendInventory(){const g=readGeneration;const s=read();const token=s?(await session()).session_handle:undefined;const [nextInventory,metadata]=await Promise.all([request("/rest/v1/photo_v2_inventory?select=sku,product_id,stock,active,price,details",{},token),request("/rest/v1/photo_catalogue_entities?select=id,kind,metadata&kind=in.(product,combo_collection)",{},token)]);assertGeneration(g);if(!Array.isArray(metadata)||!Array.isArray(nextInventory))throw Error("Catalogue data unavailable");inventory=nextInventory;applyCatalogueMetadata(metadata as CatalogueMetadataRow[]);applyInventoryPricing(inventory);if(role==="admin"||role==="manufacturer"){const rows=await db("photo_v2_stock_history?select=*&order=created_at.desc&limit=1000");assertGeneration(g);movements=rows.map((m:DbStockMovement)=>({id:m.id,productId:m.sku,change:m.change,previousQuantity:m.previous_quantity,newQuantity:m.new_quantity,reason:m.reason,createdAt:m.created_at,actor:String(m.reason||"").startsWith("Checkout request ")?"Customer checkout":"Staff"}));}else{movements=[];}notify();}
export async function backendStockUpdate(sku:string,delta:number|null,reason:string,active:boolean|null){const id=await db("rpc/photo_stock_update_v2",{method:"POST",body:JSON.stringify({p_sku:sku,p_delta:delta,p_reason:reason,p_active:active})});await refreshBackendInventory(true);return movements.find(m=>m.id===id);}

const cartPhotoPaths=new Map<string,string>();let cartWrites:Promise<void>=Promise.resolve();
async function persistCartPhoto(p:UploadedCustomerPhoto):Promise<UploadedCustomerPhoto>{const g=readGeneration;let path=p.backendPath||cartPhotoPaths.get(p.dataUrl);if(!path){path=await uploadBackendPhoto(p.dataUrl);assertGeneration(g);cartPhotoPaths.set(p.dataUrl,path);}return {...p,dataUrl:"",backendPath:path};}
async function restoreCartPhoto(p:UploadedCustomerPhoto):Promise<UploadedCustomerPhoto>{return p.backendPath?{...p,dataUrl:await photoURL(p.backendPath).catch(()=>""),backendPath:p.backendPath}:p;}
async function mapCartPhotos(lines:CartItem[],fn:(p:UploadedCustomerPhoto)=>Promise<UploadedCustomerPhoto>):Promise<CartItem[]>{return Promise.all(lines.map(async item=>({...item,uploadedPhoto:item.uploadedPhoto?await fn(item.uploadedPhoto):undefined,uploadedPhotos:item.uploadedPhotos?await Promise.all(item.uploadedPhotos.map(async g=>({...g,photos:await Promise.all(g.photos.map(fn))}))):undefined})));}
function readSavedCart():Promise<CartItem[]>{
 return sharedRead("cart-lines",async()=>{
  const g=readGeneration,s=await session();assertGeneration(g);
  const rows=await db("photo_saved_cart?select=lines&user_id=eq."+s.user.id);
  assertGeneration(g);return (rows[0]?.lines||[]) as CartItem[];
 },CUSTOMER_CACHE_MS.cart);
}
export async function backendLoadCartCount():Promise<number>{
 const g=readGeneration,lines=await readSavedCart();assertGeneration(g);
 return lines.reduce((sum,item)=>sum+item.qty,0);
}
export async function backendLoadCart():Promise<CartItem[]>{
 const g=readGeneration,rows=await readSavedCart();assertGeneration(g);
 const lines=await mapCartPhotos(rows,restoreCartPhoto);assertGeneration(g);return lines;
}
export function backendSaveCart(lines:CartItem[]):Promise<void>{
 const owner=read()?.user.id,g=readGeneration;
 if(!owner||role!=="customer")return Promise.reject(Error("Customer sign-in required."));
 const snapshot=JSON.parse(JSON.stringify(lines)) as CartItem[];
 const run=async()=>{
  assertGeneration(g);
  const auth=await session();assertGeneration(g);
  if(auth.user.id!==owner)throw Error("Session changed.");
  const clean=await mapCartPhotos(snapshot,async photo=>{
   assertGeneration(g);
   if(photo.backendPath&&!photo.backendPath.startsWith(owner+"/"))throw Error("Invalid cart photo owner.");
   const result=await persistCartPhoto(photo);assertGeneration(g);return result;
  });
  assertGeneration(g);
  await request("/rest/v1/photo_saved_cart?on_conflict=user_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({user_id:owner,lines:clean})},auth.session_handle);
  await invalidateRead("cart-lines",g,owner);assertGeneration(g);
 };
 const pending=cartWrites.catch(()=>{}).then(run);cartWrites=pending;return pending;
}
export function flushBackendCart():Promise<void>{return cartWrites;}
export async function backendCartPhotoPreview(path:string,failedUrl?:string):Promise<string>{
 const g=readGeneration,owner=read()?.user.id;
 if(!owner||role!=="customer"||!path.startsWith(owner+"/"))throw Error("Customer photo access required.");
 const result=await photoURL(path,failedUrl);assertGeneration(g);return result;
}
export async function backendRecoverPrivateMedia(source:string,explicit?:PrivateMediaRef):Promise<string|null>{
 const ref=explicit??signedMediaRef(source,process.env.NEXT_PUBLIC_SUPABASE_URL||"");if(!ref||!validPrivateMediaRef(ref))return null;
 const g=readGeneration,owner=read()?.user.id;if(!owner||!role)throw Error("Sign in to view this photo.");
 if(ref.bucket==="photo-order-images")return role==="customer"?backendCartPhotoPreview(ref.path,source||undefined):backendStaffOrderPhotoUrl(ref.path,source||undefined);
 if(ref.bucket==="profile-avatars"&&!ref.path.startsWith(owner+"/"))throw Error("Avatar access denied.");
 if(ref.bucket==="photo-campus-posts"&&role!=="admin"&&role!=="ambassador")throw Error("Post image access denied.");
 const key=ref.bucket+":"+ref.path,found=signed.get(key);if(found&&found.expires>Date.now()&&found.url!==source)return found.url;
 return sharedRead("private-image:"+key,async()=>{assertGeneration(g);const auth=await session();assertGeneration(g);const data=await request("/storage/v1/object/sign/"+ref.bucket+"/"+ref.path,{method:"POST",body:JSON.stringify({expiresIn:600})},auth.session_handle);assertGeneration(g);if(typeof data?.signedURL!=="string"||!data.signedURL)throw Error("Photo link unavailable.");const url=env().url+"/storage/v1"+data.signedURL;signed.set(key,{url,expires:Date.now()+540000});return url;});
}
export async function backendCartPhotoPath(photo:UploadedCustomerPhoto):Promise<string>{
 const g=readGeneration,owner=read()?.user.id;
 if(!owner||role!=="customer")throw Error("Customer sign-in required.");
 if(photo.backendPath&&!photo.backendPath.startsWith(owner+"/"))throw Error("Invalid cart photo owner.");
 const result=await persistCartPhoto(photo);assertGeneration(g);return result.backendPath!;
}

type CustomerStoredState={wishlist:string[];addresses:SavedAddress[];saved_upi_ids?:string[]};
let customerStateWrites:Promise<void>=Promise.resolve();
export async function backendLoadProductReviews(ids:readonly string[],signal?:AbortSignal):Promise<import("./purchase-reviews").PublicReview[]>{
 if(!ids.length)return [];
 if(ids.some(id=>!(/^[a-zA-Z0-9_-]+$/).test(id)))throw Error("Invalid product");
 const rows:import("./purchase-reviews").PublicReview[]=[];
 for(let offset=0;;offset+=100){
  const page=await request("/rest/v1/photo_v2_reviews?select=id,product_id,variant,author,city,rating,title,comment,verified,created_at,updated_at&product_id=in.("+ids.join(",")+")&order=created_at.desc,id.asc&limit=100&offset="+offset,{signal});
  if(!Array.isArray(page))throw Error("Invalid review response");
  rows.push(...page);if(page.length<100)return rows;
 }
}
export async function backendMyPurchaseReviews():Promise<import("./purchase-reviews").ReviewablePurchase[]>{
 if(role!=="customer")throw Error("Customer access required.");
 return await db("rpc/photo_my_purchase_reviews_v2",{method:"POST",body:"{}"});
}
export async function backendSavePurchaseReview(orderId:string,itemIndex:number,rating:number,comment:string|null,title:string|null){
 if(role!=="customer")throw Error("Customer access required.");
 return await db("rpc/photo_save_purchase_rating_review_v2",{method:"POST",body:JSON.stringify({p_order:orderId,p_item:itemIndex,p_rating:rating,p_title:title,p_comment:comment})});
}
export async function backendDeletePurchaseReview(id:string){
 if(role!=="customer")throw Error("Customer access required.");
 return await db("rpc/photo_delete_purchase_review_v2",{method:"POST",body:JSON.stringify({p_review:id})});
}
export async function backendLoadCustomerState():Promise<CustomerStoredState>{
 const g=readGeneration,s=await session();if(role!=="customer")throw Error("Customer access required.");assertGeneration(g);
 const rows=await db("photo_customer_state?select=wishlist,addresses&user_id=eq."+s.user.id);assertGeneration(g);
 return {wishlist:Array.isArray(rows[0]?.wishlist)?rows[0].wishlist:[],addresses:Array.isArray(rows[0]?.addresses)?rows[0].addresses:[]};
}
export function backendSaveCustomerState(patch:Partial<CustomerStoredState>):Promise<void>{
 const owner=read()?.user.id,g=readGeneration;if(!owner||role!=="customer")return Promise.reject(Error("Customer sign-in required."));
 const snapshot=JSON.parse(JSON.stringify(patch)) as Partial<CustomerStoredState>;
 const run=async()=>{assertGeneration(g);const auth=await session();assertGeneration(g);if(auth.user.id!==owner)throw Error("Session changed.");
 const update=()=>request("/rest/v1/photo_customer_state?user_id=eq."+owner+"&select=user_id",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(snapshot)},auth.session_handle);
 const rows=await update();if(rows.length===0){try{await request("/rest/v1/photo_customer_state",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({user_id:owner,...snapshot})},auth.session_handle);}catch(e){assertGeneration(g);const retry=await update();if(retry.length!==1)throw e;}}
 assertGeneration(g);
 };
 const pending=customerStateWrites.catch(()=>{}).then(run);customerStateWrites=pending;return pending;
}
export function flushBackendCustomerState(){return customerStateWrites;}
export async function backendLoadSavedUpiIds():Promise<string[]>{
 const g=readGeneration,s=await session();if(role!=="customer")throw Error("Customer access required.");assertGeneration(g);
 const rows=await db("photo_customer_state?select=saved_upi_ids&user_id=eq."+s.user.id);assertGeneration(g);
 return normalizeSavedUpiIds(rows[0]?.saved_upi_ids);
}
export async function backendSaveUpiIds(ids:string[]):Promise<void>{
 const normalized=normalizeSavedUpiIds(ids);
 if(ids.length!==normalized.length||ids.some((id,index)=>id!==normalized[index]))throw Error("Invalid or duplicate UPI ID.");
 await backendSaveCustomerState({saved_upi_ids:normalized});
}


let supportCache:(SupportTicket&{customerEmail:string;customerName:string})[]=[];
export function backendTickets(){return supportCache;}
export function refreshBackendTickets(force=false){return sharedRead("tickets",loadBackendTickets,(role==="customer")?CUSTOMER_CACHE_MS.tickets:15000,force);}
async function loadBackendTickets(){const g=readGeneration;const rows=await db("photo_v2_support?select=*&order=created_at.desc");assertGeneration(g);supportCache=rows.map((r:DbSupport)=>({id:r.id,name:r.name,email:r.email,customerEmail:r.email,customerName:r.name,subject:r.subject,message:r.message,orderId:r.order_id,status:r.status,createdAt:r.created_at}));notify();}
export async function backendCreateSupport(ticket:{subject:string;message:string;orderId?:string}){const g=readGeneration;const text=ticket.orderId?.trim();if(text)await refreshBackendOrders();assertGeneration(g);const match=text?cache.find(o=>o.id===text||o.orderNumber===text):null;if(text&&!match)throw Error("Select your own order ID or leave it blank.");const id=await db("rpc/photo_support_create_v2",{method:"POST",body:JSON.stringify({p_subject:ticket.subject,p_message:ticket.message,p_order:match?.id||null})});await refreshBackendTickets(true);return supportCache.find(t=>t.id===id)!;}
export async function backendUpdateSupport(id:string,status:string){await db("rpc/photo_support_update_v2",{method:"POST",body:JSON.stringify({p_id:id,p_status:status})});await refreshBackendTickets(true);}
export async function backendSetManufacturerActive(id:string,active:boolean){await backendSetAccountActive("manufacturer",id,active);}
export async function backendSetAccountActive(kind:"customer"|"ambassador"|"manufacturer",id:string,active:boolean){
 const auth=await session(),owner=auth.user.id;
 if(role!=="admin")throw Error("Admin access required.");
 const response=await fetch("/api/portal-session/staff?resource=account-status",{method:"PATCH",headers:{"X-MP-Session-Handle":auth.session_handle,"Content-Type":"application/json"},body:JSON.stringify({kind,id,active}),cache:"no-store"});
 const data=await response.json();
 if(!response.ok)throw Error(data.error||"Account status change failed.");
 if(read()?.user.id!==owner)throw Error("Session changed.");
 await Promise.all([refreshBackendCustomers(),refreshBackendAmbassadorDirectory(),...(role==="admin"?[refreshBackendManufacturers()]:[])]);
}
let statusCheck:Promise<void>|null=null;
export async function verifyBackendAccountStatus():Promise<void>{
 if(!role||!read())return;
 if(statusCheck)return statusCheck;
 const g=readGeneration,expected=role;
 const run=async()=>{
  const auth=await session(),owner=auth.user.id;assertGeneration(g);
  const result=await request("/rest/v1/rpc/photo_verify_portal_v3",{method:"POST",body:JSON.stringify({p_portal:expected})},auth.session_handle);
  assertGeneration(g);
  if(result?.role!==expected||result?.profile?.id!==owner||result?.profile?.active!==true){
   if(sameSession(read(),auth)){await backendSignOut(false);window.dispatchEvent(new Event("mp-account-access-revoked"));}
  }
 };
 const pending=run();statusCheck=pending;
 try{await pending;}catch(error){if(error instanceof BackendRequestError&&g===readGeneration){if(error.status===401&&read())await confirmSessionAfterData401(read()!,g);else if(error.status===403){await backendSignOut(false);window.dispatchEvent(new Event("mp-account-access-revoked"));}}throw error;}finally{if(statusCheck===pending)statusCheck=null;}
}

// The database owns identity; only explicitly granted profile columns may be patched.
export async function backendLoadCustomerPersonalDetails(){
 const g=readGeneration,s=await session();if(role!=="customer"||profile?.id!==s.user.id)throw Error("Customer access required.");assertGeneration(g);
 const name=profile.name;
 const rows=await db("photo_customer_state?select=first_name,last_name,gender&user_id=eq."+s.user.id);assertGeneration(g);
 return customerPersonalDetails(rows[0],name);
}
export async function backendUpdateProfile(input: Partial<Pick<CustomerProfile,"name"|"phone"|"city"|"firstName"|"lastName"|"gender">> & {address?:string}): Promise<CustomerProfile> {
 const s=await session(); if(!role||!profile||profile.id!==s.user.id) throw Error("Sign in before editing your profile.");
 if(input.firstName!==undefined||input.lastName!==undefined||input.gender!==undefined){
   if(role!=="customer"||typeof input.firstName!=="string"||typeof input.lastName!=="string"||typeof input.phone!=="string")throw Error("Customer personal details required.");
   const g=readGeneration;
   const updated=await db("rpc/photo_update_customer_personal_details_v2",{method:"POST",body:JSON.stringify({p_first:input.firstName,p_last:input.lastName,p_phone:input.phone,p_gender:input.gender??null})});
   assertGeneration(g);
   if(!updated||updated.id!==s.user.id||!updated.active||read()?.user.id!==s.user.id)throw Error("Profile update was not authorized.");
   profileAddress=updated.address||"";profile={id:updated.id,email:updated.email,name:updated.name,phone:updated.phone||"",city:updated.city||"",status:"Active",registeredAt:updated.created_at,avatarUrl:profile?.avatarUrl};notify();return profile;
 }
 const changes: Record<string,string>={};
 for(const field of ["name","phone","city","address"] as const){const value=input[field];if(typeof value==="string") changes[field]=value.trim();}
 if(changes.name!==undefined&&changes.name.length<2)throw Error("Enter a name with at least two characters.");
 const rows=await db("photo_profiles?id=eq."+s.user.id+"&select=id,email,name,phone,city,active,created_at,address",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(changes)});
 if(!Array.isArray(rows)||rows.length!==1||rows[0].id!==s.user.id||!rows[0].active)throw Error("Profile update was not authorized.");
 if(read()?.user.id!==s.user.id)throw Error("Session changed while saving.");
 const p=rows[0];profileAddress=p.address||"";profile={id:p.id,email:p.email,name:p.name,phone:p.phone||"",city:p.city||"",status:"Active",registeredAt:p.created_at,avatarUrl:profile?.avatarUrl};notify();return profile;
}

// Upload a new immutable object, then save its reference. Keep the old image until the reference succeeds.
export async function backendSaveAvatar(photo: string|null):Promise<string>{
 const s=await session(),owner=s.user.id;
 if(!role||profile?.id!==owner)throw Error("Sign in before changing your picture.");
 const oldPath=avatarPath;
 let nextPath:string|null=null, nextURL="";
 if(photo){
  const blob=await (await fetch(photo)).blob();
  if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||!blob.size||blob.size>5242880)throw Error("Choose JPEG, PNG or WebP up to 5 MB.");
  nextPath=owner+"/"+crypto.randomUUID();
  const response=await fetch(backendDataEndpoint("/storage/v1/object/profile-avatars/"+nextPath,true),{method:"POST",headers:{"Content-Type":blob.type,"X-MP-Session-Handle":s.session_handle},body:blob,credentials:"same-origin"});
  if(!response.ok)throw Error("Profile picture upload failed.");
 }
 // Use the original authenticated token throughout the mutation, never another account's session.
 async function remove(path:string){await request("/storage/v1/object/profile-avatars",{method:"DELETE",body:JSON.stringify({prefixes:[path]})},s.session_handle);}
 try{
  if(read()?.user.id!==owner)throw Error("Session changed.");
  if(nextPath)nextURL=await avatarURL(nextPath,owner);
  const rows=await request("/rest/v1/photo_profiles?id=eq."+owner+"&select=id,avatar_path",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({avatar_path:nextPath})},s.session_handle);
  if(!Array.isArray(rows)||rows.length!==1||rows[0].id!==owner||rows[0].avatar_path!==nextPath)throw Error("Profile picture update was not authorized.");
 }catch(error){if(nextPath)await remove(nextPath).catch(()=>{});throw error;}
 if(oldPath&&oldPath!==nextPath&&oldPath.startsWith(owner+"/"))await remove(oldPath).catch(()=>{});
 if(read()?.user.id!==owner||profile?.id!==owner)throw Error("Session changed.");
 avatarPath=nextPath;profile={...profile,avatarUrl:nextURL||undefined};notify();return nextURL;
}

export async function backendUpdateAmbassadorExtras(input:Partial<AmbassadorExtras>):Promise<AmbassadorExtras>{
 const auth=await session(), owner=auth.user.id;
 if(role!=="ambassador"||profile?.id!==owner)throw Error("Ambassador sign-in required.");
 const body:Record<string,unknown>={};
 for(const k of ["college","pincode","bio"] as const){if(input[k]!==undefined)body[k]=input[k]!.trim();}
 if(input.social!==undefined)body.social_links=input.social.trim()?[input.social.trim()]:[];
 if(body.pincode&& !/^\d{6}$/.test(String(body.pincode)))throw Error("Enter a valid 6-digit pincode.");
 if(!Object.keys(body).length)return ambassadorExtras;
 const rows=await request("/rest/v1/photo_ambassadors?user_id=eq."+owner+"&select=user_id,college,pincode,social_links,bio",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)},auth.session_handle);
 if(rows?.length!==1||rows[0].user_id!==owner||read()?.user.id!==owner)throw Error("Ambassador profile update not authorized.");
 ambassadorExtras=readExtras(rows[0]);notify();return ambassadorExtras;
}
function mapApplication(row:DbApplication,email:string):AmbassadorApplication{
 const date=(v:string)=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"";
 return {id:row.id,customerId:row.customer_id,fullName:row.full_name,email,phone:row.phone,college:row.college||undefined,pincode:row.pincode||undefined,socialLinks:row.social,reason:row.reason,experience:row.experience||undefined,status:row.status,submittedAt:date(row.created_at),reviewedAt:row.reviewed_at?date(row.reviewed_at):undefined,reviewNotes:row.review_notes||undefined};
}
export function refreshBackendApplications(force=false){return sharedRead("applications",loadBackendApplications,(role==="customer")?CUSTOMER_CACHE_MS.applications:15000,force);}
async function loadBackendApplications(){
 const g=readGeneration,auth=await session(), owner=auth.user.id;
 assertGeneration(g);
 // RLS restricts these reads to owners or existing authorized staff.
 const rows=await request("/rest/v1/photo_applications?select=*&order=created_at.desc",{},auth.session_handle);
 assertGeneration(g);
 const ids=[...new Set<string>(rows.map((r:DbApplication)=>r.customer_id))];
 const profiles=ids.length?await request("/rest/v1/photo_profiles?select=id,email&id=in.("+ids.join(",")+")",{},auth.session_handle):[];
 const emails=new Map<string,string>(profiles.map((p:{id:string;email:string})=>[p.id,p.email]));
 if(g!==readGeneration||read()?.user.id!==owner)return [];
 applicationCache=rows.map((r:DbApplication)=>mapApplication(r,emails.get(r.customer_id)||""));notify();return applicationCache;
}
export async function backendSubmitApplication(input:{fullName:string;phone:string;college:string;pincode:string;socialLinks:string;reason:string;experience?:string}):Promise<AmbassadorApplication>{
 const g=readGeneration,auth=await session(),owner=auth.user.id;
 assertGeneration(g);
 if(role!=="customer"||profile?.id!==owner)throw Error("Customer sign-in required.");
 const rows=await request("/rest/v1/photo_applications",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({customer_id:owner,full_name:input.fullName.trim(),phone:input.phone.trim(),college:input.college,pincode:input.pincode,social:input.socialLinks.trim(),reason:input.reason.trim(),experience:input.experience?.trim()||""})},auth.session_handle);
 if(rows?.length!==1||rows[0].customer_id!==owner||read()?.user.id!==owner)throw Error("Application submission could not be verified.");
 const app=mapApplication(rows[0],auth.user.email);await invalidateRead("applications",g,auth.user.id);assertGeneration(g);applicationCache=[app,...applicationCache.filter(a=>a.id!==app.id)];notify();return app;
}
