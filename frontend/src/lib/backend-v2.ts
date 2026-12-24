import { CUSTOMER_CACHE_MS } from "@/lib/customer-page-data";
import type { AmbassadorApplication, CustomerOrder, CustomerProfile, CartItem, UploadedCustomerPhoto, SupportTicket } from "@/types/store";
import { ORDER_STAGES } from "@/data/catalogue";
type Role = "customer" | "admin" | "manufacturer" | "ambassador";
let ambassadorRef="";export function backendAmbassadorCode(){return ambassadorRef;}
type Session = { client_session_id?:string; access_token:string; refresh_token:string; expires_at?:number; user:{id:string;email:string} };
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
function storageKey(){return portalKey(contextPortal());}
// Called only at the portal boundary; switching context clears memory, not credentials.
export function selectBackendPortal(portal:Role){
 if(activePortal===portal)return;
 if(activePortal!==null)clearSessionCache();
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
export type StaffAmbassadorRecord={id:string;name:string;email:string;phone:string;city:string;college:string;pincode:string;social:string;bio:string;referralCode:string;active:boolean;approvedAt:string;applicationId:string};
let ambassadorDirectory:StaffAmbassadorRecord[]=[];
let ambassadorDirectoryError="";
let ambassadorDirectoryRequest:Promise<void>|null=null;
export function backendAmbassadorDirectory(){return role==="admin"||role==="manufacturer"?ambassadorDirectory:[];}
export function backendAmbassadorDirectoryError(){return ambassadorDirectoryError;}
export async function refreshBackendAmbassadorDirectory():Promise<void>{
 if(role!=="admin"&&role!=="manufacturer")return;
 if(ambassadorDirectoryRequest)return ambassadorDirectoryRequest;
 const auth=await session(),owner=auth.user.id,g=readGeneration;
 const run=async()=>{
  try{
   const response=await limitedFetch("/api/staff/ambassadors",{headers:{Authorization:"Bearer "+auth.access_token},cache:"no-store"},"staff");
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Ambassador directory unavailable.");
   if(g!==readGeneration||read()?.user.id!==owner)return;
   ambassadorDirectory=data.ambassadors;applicationCache=data.applications;ambassadorDirectoryError="";
  }catch(error){if(g===readGeneration&&read()?.user.id===owner){ambassadorDirectoryError=(error as Error).message;}}
  finally{if(g===readGeneration&&read()?.user.id===owner)notify();}
 };
 const pending=run();ambassadorDirectoryRequest=pending;
 try{await pending;}finally{if(ambassadorDirectoryRequest===pending)ambassadorDirectoryRequest=null;}
}

let customerDirectory:CustomerProfile[]=[];
let directoryError="";
let directoryRequest:Promise<void>|null=null;
export function backendCustomerDirectory(){return role==="admin"||role==="manufacturer"?customerDirectory:[];}
export function backendCustomerDirectoryError(){return directoryError;}
export async function refreshBackendCustomers():Promise<void>{
 if(role!=="admin"&&role!=="manufacturer")return;
 if(directoryRequest)return directoryRequest;
 const auth=await session(),owner=auth.user.id,g=readGeneration;
 const run=async()=>{
  try{
   const response=await limitedFetch("/api/staff/customers",{headers:{Authorization:"Bearer "+auth.access_token},cache:"no-store"},"staff");
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"Customer directory unavailable.");
   if(g!==readGeneration||read()?.user.id!==owner)return;
   customerDirectory=data.customers;directoryError="";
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
function readExtras(row:any):AmbassadorExtras{return {college:row.college||"",pincode:row.pincode||"",social:socialText(row.social_links),bio:row.bio||""};}

export function backendAvatarPath(){return avatarPath;}
async function avatarURL(path:string, owner:string):Promise<string>{
 if(!path.startsWith(owner+"/"))throw Error("Invalid avatar path.");
 const data=await request("/storage/v1/object/sign/profile-avatars/"+path,{method:"POST",body:JSON.stringify({expiresIn:3600})},(await session()).access_token);
 return env().url+"/storage/v1"+data.signedURL;
}
export async function refreshBackendAvatar():Promise<string>{
 const owner=profile?.id,path=avatarPath,g=readGeneration;
 if(!owner||!path)return "";
 const url=await avatarURL(path,owner);
 if(g!==readGeneration||profile?.id!==owner||avatarPath!==path||read()?.user.id!==owner)return "";
 profile={...profile,avatarUrl:url};return url;
}

let staffCache: {id:string;name:string;email:string;phone:string;password:string;active:boolean;createdAt:string}[]=[];
export function backendManufacturers(){return staffCache;}
export function refreshBackendManufacturers(force=false){return sharedRead("manufacturers",loadBackendManufacturers,15000,force);}
async function loadBackendManufacturers(){const g=readGeneration;if(role!=="admin")return;const s=await session();const r=await limitedFetch("/api/admin/manufacturers",{headers:{Authorization:"Bearer "+s.access_token},cache:"no-store"},"staff");if(r.ok){const data=await r.json();assertGeneration(g);staffCache=data.accounts;notify();}}
let role:Role|null=null;
const signed=new Map<string,{url:string,expires:number}>();
async function photoURL(path:string){const found=signed.get(path);if(found&&found.expires>Date.now())return found.url;return sharedRead("photo:"+path,()=>signOrderPhoto(path));}
let photoSlots=0;
const photoQueue:Array<()=>void>=[];
async function signOrderPhoto(path:string){
 const g=readGeneration;
 if(photoSlots>=4)await new Promise<void>(resolve=>photoQueue.push(resolve));else photoSlots++;
 try{assertGeneration(g);const s=await session();assertGeneration(g);const data=await request("/storage/v1/object/sign/photo-order-images/"+path,{method:"POST",body:JSON.stringify({expiresIn:600})},s.access_token);assertGeneration(g);const {url}=env();const src=url+"/storage/v1"+data.signedURL;signed.set(path,{url:src,expires:Date.now()+540000});return src;}finally{const next=photoQueue.shift();if(next)next();else photoSlots--;}}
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
function read():Session|null {
 try{
  const value=JSON.parse(localStorage.getItem(storageKey())||"null");
  return validSession(value)?value:null;
 }catch{return null;}
}
function validSession(value:any):value is Session{
 return !!value&&typeof value.access_token==="string"&&!!value.access_token&&typeof value.refresh_token==="string"&&!!value.refresh_token&&typeof value.user?.id==="string"&&!!value.user.id&&typeof value.user.email==="string"&&(value.expires_at===undefined||Number.isFinite(value.expires_at));
}
function identity(s:Session){return s.client_session_id||s.user.id;}
function save(s:Session){if(!validSession(s))throw Error("Invalid authentication response.");localStorage.setItem(storageKey(),JSON.stringify(s));sessionOwner=s.user.id;sessionIdentity=identity(s);}
class PortalAccessError extends Error {}
class BackendRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function request(path:string,init:RequestInit={},auth?:string){
 const {url,token}=env();
 const response=await limitedFetch(url+path,{...init,headers:{apikey:token,...(auth?{Authorization:"Bearer "+auth}:{}),"Content-Type":"application/json",...init.headers},cache:"no-store"},rateGroup(path));
 const t=await response.text();let data;try{data=t?JSON.parse(t):null}catch{data=t}
 if(!response.ok)throw new BackendRequestError(data?.message||data?.msg||data?.error_description||"Backend request failed ("+response.status+")",response.status);
 return data;
}
function fresh(s:Session){return !!s.expires_at&&s.expires_at>Date.now()/1000+45;}
function sameSession(a:Session|null,b:Session){return !!a&&a.user.id===b.user.id&&identity(a)===identity(b);}
async function session():Promise<Session>{
 const original=read();if(!original)throw Error("Please sign in.");
 if(sessionOwner&&(original.user.id!==sessionOwner||identity(original)!==sessionIdentity))throw Error("Session changed.");
 if(fresh(original))return original;
 if(!refreshing){
  const g=readGeneration;
  const refresh=async()=>{
   assertGeneration(g);
   const current=read();
   if(!sameSession(current,original))throw Error("Session changed.");
   if(fresh(current!))return current!;
   try{
    const next=await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:current!.refresh_token})});
    assertGeneration(g);
    if(!sameSession(read(),current!))throw Error("Session changed.");
    if(!validSession(next)||next.user.id!==current!.user.id||!fresh(next)){
     await backendSignOut(false);throw Error("Invalid refreshed session. Please sign in.");
    }
    const latest=read();
    if(latest?.refresh_token!==current!.refresh_token){
     if(sameSession(latest,current!)&&fresh(latest!))return latest!;
     throw Error("Session changed.");
    }
    const updated={...next,client_session_id:current!.client_session_id};save(updated);return updated;
   }catch(error){
    if(error instanceof BackendRequestError&&[400,401,403].includes(error.status)&&g===readGeneration&&sameSession(read(),current!)){
     const latest=read();
     if(latest?.refresh_token!==current!.refresh_token&&fresh(latest!))return latest!;
     await backendSignOut(false);
    }
    throw error;
   }
  };
  // Browser-wide lock prevents rotating the same refresh token in two tabs.
  const locks=typeof navigator!=="undefined"?navigator.locks:undefined;
  const work:Promise<Session>=locks?Promise.resolve(locks.request("mp-backend-refresh-"+contextPortal(),refresh)).then(value=>value):refresh();
  refreshing=work;void work.finally(()=>{if(refreshing===work)refreshing=null;}).catch(()=>{});
 }
 return refreshing;
}
async function db(path:string,init:RequestInit={}){
 const g=readGeneration,auth=await session();assertGeneration(g);
 try{const data=await request("/rest/v1/"+path,init,auth.access_token);assertGeneration(g);if(!sameSession(read(),auth))throw Error("Session changed.");return data;}
 catch(error){if(error instanceof BackendRequestError&&error.status===401&&g===readGeneration&&sameSession(read(),auth)&&read()?.access_token===auth.access_token)await backendSignOut(false);throw error;}
}
export function currentBackendRole(){return role;}
export function backendProfile(){return profile;}
export function backendOrders(){return cache;}
function notify(){window.dispatchEvent(new Event("mp-portal-data-updated"));}
export function refreshBackendOrders(force=false){return sharedRead("orders",loadBackendOrders,(role==="customer")?CUSTOMER_CACHE_MS.orders:15000,force);}
async function loadBackendOrders(){const g=readGeneration;const owner=(await session()).user.id;assertGeneration(g);const rows=await db("photo_v2_orders?select=*&order=created_at.desc");assertGeneration(g);const eager=role!=="customer";const next=await Promise.all(rows.map(async(r:any)=>({id:r.id,orderNumber:"MP-"+r.id.slice(0,8).toUpperCase(),customerId:r.customer_id,customerName:r.customer_name,customerEmail:r.customer_email,customerPhone:r.customer_phone,date:new Date(r.created_at).toLocaleDateString("en-GB"),status:ORDER_STAGES[r.stage],stageIndex:r.stage,stageHistory:r.stage_history,items:await Promise.all(r.items.map(async(item:any)=>({...item,uploadedPhotos:item.photos?.length?[{groupId:"stored",groupLabel:"Order photos",requiredCount:item.photos.length,photos:await Promise.all(item.photos.map(async(path:string)=>({backendPath:path,dataUrl:eager?await photoURL(path).catch(()=>""):"",fileName:path.split("/").pop()||"photo",fileSize:0,mimeType:"image/jpeg"})))}]:[]}))),subtotal:r.subtotal,gst:r.gst,total:r.subtotal+r.gst,paymentMethod:"Payment not collected online",paymentStatus:r.payment_status,deliveryAddress:r.delivery_address,deliveryNotes:r.delivery_notes,estimatedDispatch:"4-5 business days"})));if(g===readGeneration&&read()?.user.id===owner){cache=next;notify();}return cache;}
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
  const dataUrl=await photoURL(photo.backendPath);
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
  if(g===readGeneration && (contextPortal()!=="ambassador" || error instanceof PortalAccessError || (error instanceof BackendRequestError && [401,403].includes(error.status))))await backendSignOut(false);
  throw error;
 });
}
async function loadBackendSession():Promise<Role|null>{
 if(!read()){if(role||localStorage.getItem(storageKey()))await backendSignOut(false);return null;}
 const g=readGeneration,s=await session();sessionOwner=s.user.id;sessionIdentity=identity(s);
 const result=await db("rpc/photo_verify_portal_v3",{method:"POST",body:JSON.stringify({p_portal:contextPortal()})});
 assertGeneration(g);
 const p=result?.profile,nextRole=result?.role as Role;
 if(!p?.active||p.id!==s.user.id||nextRole!==contextPortal())throw new PortalAccessError("Session identity or portal access could not be verified.");
 const nextRef=result.ambassador?.referral_code||"",nextExtras=result.ambassador?readExtras(result.ambassador):emptyExtras();
 const previousAvatar=profile&&profile.id===p.id&&avatarPath===(p.avatar_path||null)?profile.avatarUrl:undefined;
 avatarPath=p.avatar_path||null;profileAddress=p.address||"";
 profile={id:p.id,email:p.email,name:p.name,phone:p.phone,city:p.city,status:"Active",registeredAt:p.created_at,avatarUrl:previousAvatar};
 role=nextRole;ambassadorRef=nextRef;ambassadorExtras=nextExtras;
 sessionOwner=s.user.id;
 return role;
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
        await refreshCustomerAvatarForAmbassador();
      }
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
  if(expected==="admin")jobs.push(refreshBackendManufacturers());
  if(expected==="admin"||expected==="manufacturer")jobs.push(refreshBackendCustomers(),refreshBackendAmbassadorDirectory());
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
export async function backendSignIn(email:string,password:string,expected:Role){selectBackendPortal(expected);await backendSignOut(false,"login");const g=readGeneration;const s=await request("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})});assertGeneration(g);save({...s,client_session_id:crypto.randomUUID()});try{if(await restoreBackend()!==expected)throw Error("This account does not have "+expected+" access.");return profile!;}catch(e){if(g===readGeneration)await backendSignOut(false,"login");throw e;}}
export async function backendRegister(email:string,password:string,name:string,phone:string){
 selectBackendPortal("customer");await backendSignOut(false,"login");const g=readGeneration;
 try{
  const s=await request("/auth/v1/signup",{method:"POST",body:JSON.stringify({email,password,data:{name,phone}})});
  if(!s.access_token)throw Error("Check your email to verify registration before signing in.");
  assertGeneration(g);save({...s,client_session_id:crypto.randomUUID()});
  if(await restoreBackend()!=="customer")throw Error("Customer account required.");return profile!;
 }catch(error){if(g===readGeneration)await backendSignOut(false,"login");throw error;}
}
function clearSessionCache(reason:"logout"|"login"="logout"){
 readGeneration++;cartWrites=Promise.resolve();statusCheck=null;sessionOwner=null;sessionIdentity=null;refreshing=null;pendingReads.clear();lastReads.clear();cache=[];staffCache=[];movements=[];supportCache=[];cartPhotoPaths.clear();signed.clear();profile=null;avatarPath=null;profileAddress="";ambassadorExtras=emptyExtras();applicationCache=[];ambassadorDirectory=[];ambassadorDirectoryError="";ambassadorDirectoryRequest=null;customerDirectory=[];directoryError="";directoryRequest=null;role=null;ambassadorRef="";notify();
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("mp-session-ended",{detail:{reason}}));
}
export async function backendSignOut(remote=true,reason:"logout"|"login"="logout"){
 const s=read();localStorage.removeItem(storageKey());clearSessionCache(reason);
 if(remote&&s){try{await request("/auth/v1/logout?scope=local",{method:"POST"},s.access_token);}catch{ /* Local access is cleared even when the server is unavailable. */ }}
}
export function installBackendSessionSync(){
 const sync=(event:StorageEvent)=>{
  if(event.key!==storageKey()&&event.key!==null)return;
  const stored=read(),next=stored?.user.id||null;
  if(next===sessionOwner&&stored&&identity(stored)===sessionIdentity)return;
  clearSessionCache();
  if(next)window.dispatchEvent(new Event("mp-session-changed"));
 };
 window.addEventListener("storage",sync);
 return ()=>window.removeEventListener("storage",sync);
}

export type CheckoutLine={sku:string;qty:number;photos:string[];googleDriveLink?:string;monogram?:string};
export async function uploadBackendPhoto(dataUrl:string){const g=readGeneration,s=await session();assertGeneration(g);const blob=await (await fetch(dataUrl)).blob();assertGeneration(g);if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||blob.size>5242880)throw Error("Photo must be JPEG, PNG or WebP under 5 MB.");const path=s.user.id+"/"+crypto.randomUUID();const {url,token}=env();const r=await limitedFetch(url+"/storage/v1/object/photo-order-images/"+path,{method:"POST",headers:{apikey:token,Authorization:"Bearer "+s.access_token,"Content-Type":blob.type},body:blob},"storage");if(!r.ok)throw Error("Photo upload failed.");assertGeneration(g);return path;}
export async function backendCheckout(requestId:string,p:{customerName:string;customerPhone:string;deliveryAddress:string;deliveryNotes?:string},lines:CheckoutLine[]){const id=await db("rpc/photo_checkout_v2",{method:"POST",body:JSON.stringify({p_request:requestId,p_name:p.customerName,p_phone:p.customerPhone,p_address:p.deliveryAddress,p_notes:p.deliveryNotes||"",p_lines:lines})});const all=await refreshBackendOrders(true);await refreshBackendInventory(true).catch(()=>{});const order=all.find(o=>o.id===id);if(!order)throw Error("Order saved; refresh to see your order.");return order;}
export async function backendUpdateOrder(id:string,expected:number,target:number,reason?:string,payment?:string){await db("rpc/photo_order_update_v2",{method:"POST",body:JSON.stringify({p_id:id,p_expected:expected,p_target:target,p_reason:reason||null,p_payment:payment||null})});return (await refreshBackendOrders(true)).find(o=>o.id===id);}


export async function backendCreateManufacturer(input:{name:string;email:string;phone?:string;password:string}){const s=await session();const r=await fetch("/api/admin/manufacturers",{method:"POST",headers:{Authorization:"Bearer "+s.access_token,"Content-Type":"application/json"},body:JSON.stringify(input)});const data=await r.json();if(!r.ok)throw Error(data.error||"Cannot create manufacturer.");await refreshBackendManufacturers(true);return data.account;}


let inventory:{sku:string;product_id:string;stock:number;active:boolean}[]=[];let movements:{id:string;productId:string;change:number;previousQuantity:number;newQuantity:number;reason:string;createdAt:string;actor?:string}[]=[];
export function backendInventory(){return inventory;}
export function backendMovements(){return movements;}
export function refreshBackendInventory(force=false){return sharedRead("inventory",loadBackendInventory,(role==="customer"||!role)?CUSTOMER_CACHE_MS.inventory:15000,force);}
async function loadBackendInventory(){const g=readGeneration;const s=read();const nextInventory=await request("/rest/v1/photo_v2_inventory?select=sku,product_id,stock,active",{},s?(await session()).access_token:undefined);assertGeneration(g);inventory=nextInventory;if(role==="admin"||role==="manufacturer"){const rows=await db("photo_v2_stock_history?select=*&order=created_at.desc&limit=1000");assertGeneration(g);movements=rows.map((m:any)=>({id:m.id,productId:m.sku,change:m.change,previousQuantity:m.previous_quantity,newQuantity:m.new_quantity,reason:m.reason,createdAt:m.created_at,actor:String(m.reason||"").startsWith("Checkout request ")?"Customer checkout":"Staff"}));}else{movements=[];}notify();}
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
  await request("/rest/v1/photo_saved_cart?on_conflict=user_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({user_id:owner,lines:clean})},auth.access_token);
  await invalidateRead("cart-lines",g,owner);assertGeneration(g);
 };
 const pending=cartWrites.catch(()=>{}).then(run);cartWrites=pending;return pending;
}
export function flushBackendCart():Promise<void>{return cartWrites;}
export async function backendCartPhotoPath(photo:UploadedCustomerPhoto):Promise<string>{
 const g=readGeneration,owner=read()?.user.id;
 if(!owner||role!=="customer")throw Error("Customer sign-in required.");
 if(photo.backendPath&&!photo.backendPath.startsWith(owner+"/"))throw Error("Invalid cart photo owner.");
 const result=await persistCartPhoto(photo);assertGeneration(g);return result.backendPath!;
}

let supportCache:(SupportTicket&{customerEmail:string;customerName:string})[]=[];
export function backendTickets(){return supportCache;}
export function refreshBackendTickets(force=false){return sharedRead("tickets",loadBackendTickets,(role==="customer")?CUSTOMER_CACHE_MS.tickets:15000,force);}
async function loadBackendTickets(){const g=readGeneration;const rows=await db("photo_v2_support?select=*&order=created_at.desc");assertGeneration(g);supportCache=rows.map((r:any)=>({id:r.id,name:r.name,email:r.email,customerEmail:r.email,customerName:r.name,subject:r.subject,message:r.message,orderId:r.order_id,status:r.status,createdAt:r.created_at}));notify();}
export async function backendCreateSupport(ticket:{subject:string;message:string;orderId?:string}){const g=readGeneration;const text=ticket.orderId?.trim();if(text)await refreshBackendOrders();assertGeneration(g);const match=text?cache.find(o=>o.id===text||o.orderNumber===text):null;if(text&&!match)throw Error("Select your own order ID or leave it blank.");const id=await db("rpc/photo_support_create_v2",{method:"POST",body:JSON.stringify({p_subject:ticket.subject,p_message:ticket.message,p_order:match?.id||null})});await refreshBackendTickets(true);return supportCache.find(t=>t.id===id)!;}
export async function backendUpdateSupport(id:string,status:string){await db("rpc/photo_support_update_v2",{method:"POST",body:JSON.stringify({p_id:id,p_status:status})});await refreshBackendTickets(true);}
export async function backendSetManufacturerActive(id:string,active:boolean){await backendSetAccountActive("manufacturer",id,active);}
export async function backendSetAccountActive(kind:"customer"|"ambassador"|"manufacturer",id:string,active:boolean){
 const auth=await session(),owner=auth.user.id;
 if(role!=="admin"&&role!=="manufacturer")throw Error("Staff access required.");
 const response=await fetch("/api/staff/accounts/status",{method:"PATCH",headers:{Authorization:"Bearer "+auth.access_token,"Content-Type":"application/json"},body:JSON.stringify({kind,id,active}),cache:"no-store"});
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
  const result=await request("/rest/v1/rpc/photo_verify_portal_v3",{method:"POST",body:JSON.stringify({p_portal:expected})},auth.access_token);
  assertGeneration(g);
  if(result?.role!==expected||result?.profile?.id!==owner||result?.profile?.active!==true){
   if(sameSession(read(),auth)){await backendSignOut(false);window.dispatchEvent(new Event("mp-account-access-revoked"));}
  }
 };
 const pending=run();statusCheck=pending;
 try{await pending;}catch(error){if(error instanceof BackendRequestError&&[401,403].includes(error.status)&&g===readGeneration){await backendSignOut(false);window.dispatchEvent(new Event("mp-account-access-revoked"));}throw error;}finally{if(statusCheck===pending)statusCheck=null;}
}

// The database owns identity; only explicitly granted profile columns may be patched.
export async function backendUpdateProfile(input: Partial<Pick<CustomerProfile,"name"|"phone"|"city">> & {address?:string}): Promise<CustomerProfile> {
 const s=await session(); if(!role||!profile||profile.id!==s.user.id) throw Error("Sign in before editing your profile.");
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
  const {url,token}=env();
  const response=await fetch(url+"/storage/v1/object/profile-avatars/"+nextPath,{method:"POST",headers:{apikey:token,Authorization:"Bearer "+s.access_token,"Content-Type":blob.type},body:blob});
  if(!response.ok)throw Error("Profile picture upload failed.");
 }
 // Use the original authenticated token throughout the mutation, never another account's session.
 async function remove(path:string){await request("/storage/v1/object/profile-avatars",{method:"DELETE",body:JSON.stringify({prefixes:[path]})},s.access_token);}
 try{
  if(read()?.user.id!==owner)throw Error("Session changed.");
  if(nextPath)nextURL=await avatarURL(nextPath,owner);
  const rows=await request("/rest/v1/photo_profiles?id=eq."+owner+"&select=id,avatar_path",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({avatar_path:nextPath})},s.access_token);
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
 const rows=await request("/rest/v1/photo_ambassadors?user_id=eq."+owner+"&select=user_id,college,pincode,social_links,bio",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)},auth.access_token);
 if(rows?.length!==1||rows[0].user_id!==owner||read()?.user.id!==owner)throw Error("Ambassador profile update not authorized.");
 ambassadorExtras=readExtras(rows[0]);notify();return ambassadorExtras;
}
function mapApplication(row:any,email:string):AmbassadorApplication{
 const date=(v:string)=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"";
 return {id:row.id,customerId:row.customer_id,fullName:row.full_name,email,phone:row.phone,college:row.college||undefined,pincode:row.pincode||undefined,socialLinks:row.social,reason:row.reason,experience:row.experience||undefined,status:row.status,submittedAt:date(row.created_at),reviewedAt:row.reviewed_at?date(row.reviewed_at):undefined,reviewNotes:row.review_notes||undefined};
}
export function refreshBackendApplications(force=false){return sharedRead("applications",loadBackendApplications,(role==="customer")?CUSTOMER_CACHE_MS.applications:15000,force);}
async function loadBackendApplications(){
 const g=readGeneration,auth=await session(), owner=auth.user.id;
 assertGeneration(g);
 // RLS restricts these reads to owners or existing authorized staff.
 const rows=await request("/rest/v1/photo_applications?select=*&order=created_at.desc",{},auth.access_token);
 assertGeneration(g);
 const ids=[...new Set<string>(rows.map((r:any)=>r.customer_id))];
 const profiles=ids.length?await request("/rest/v1/photo_profiles?select=id,email&id=in.("+ids.join(",")+")",{},auth.access_token):[];
 const emails=new Map<string,string>(profiles.map((p:any)=>[p.id,p.email]));
 if(g!==readGeneration||read()?.user.id!==owner)return [];
 applicationCache=rows.map((r:any)=>mapApplication(r,emails.get(r.customer_id)||""));notify();return applicationCache;
}
export async function backendSubmitApplication(input:{fullName:string;phone:string;college:string;pincode:string;socialLinks:string;reason:string;experience?:string}):Promise<AmbassadorApplication>{
 const g=readGeneration,auth=await session(),owner=auth.user.id;
 assertGeneration(g);
 if(role!=="customer"||profile?.id!==owner)throw Error("Customer sign-in required.");
 const rows=await request("/rest/v1/photo_applications",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({customer_id:owner,full_name:input.fullName.trim(),phone:input.phone.trim(),college:input.college,pincode:input.pincode,social:input.socialLinks.trim(),reason:input.reason.trim(),experience:input.experience?.trim()||""})},auth.access_token);
 if(rows?.length!==1||rows[0].customer_id!==owner||read()?.user.id!==owner)throw Error("Application submission could not be verified.");
 const app=mapApplication(rows[0],auth.user.email);await invalidateRead("applications",g,auth.user.id);assertGeneration(g);applicationCache=[app,...applicationCache.filter(a=>a.id!==app.id)];notify();return app;
}
