import express, { Router, type Request, type Response } from 'express';
import { timingSafeEqual, createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env';
import { createChatbotPersistenceClient } from '../config/chatbot-supabase';
import { createRequestScopedSupabaseClient } from '../config/supabase';
import { asyncHandler } from '../utils/asyncHandler';
import { detectImageFormatFromBuffer } from '../utils/imageValidation';

type Role = 'customer' | 'ambassador' | 'manufacturer' | 'admin';
type Access = readonly Role[] | 'public';
const everyone: readonly Role[] = ['customer','ambassador','manufacturer','admin'];
const staff: readonly Role[] = ['admin','manufacturer'];
const orderRoles: readonly Role[] = ['customer','manufacturer','admin'];
const customer: readonly Role[] = ['customer'];
const admin: readonly Role[] = ['admin'];
const ambassador: readonly Role[] = ['ambassador'];
const publicReads=['photo_v2_inventory','photo_catalogue_entities','photo_v2_colleges','photo_v2_reviews','photo_images'];
const tables: Record<string, Partial<Record<string,Access>>> = {
  photo_v2_orders: {GET:orderRoles},
  photo_profiles: {GET:everyone,PATCH:everyone},
  photo_saved_cart: {GET:customer,POST:customer},
  photo_customer_state: {GET:customer,POST:customer,PATCH:customer},
  photo_applications: {GET:['customer','ambassador','admin'],POST:customer},
  photo_ambassadors: {GET:ambassador,PATCH:ambassador},
  photo_v2_notifications: {GET:everyone,PATCH:everyone},
  photo_v2_posts: {GET:['admin','ambassador']},
  photo_v2_post_recipients: {GET:['admin','ambassador']},
  photo_v2_audit_events: {GET:admin},
  photo_v2_stock_history: {GET:staff},
  photo_v2_support: {GET:orderRoles},
};
const rpcs: Record<string,Access> = {
  photo_pricing_settings_v2:'public',
  photo_verify_portal_v3:everyone,
  photo_quote_v2:customer,
  photo_checkout_preview_v2:customer,
  photo_submit_review_v2:customer,
  photo_update_customer_personal_details_v2:customer,
  photo_support_create_v2:customer,
  photo_support_update_v2:staff,
  photo_order_assign_v2:admin,
  photo_order_update_v2:staff,
  photo_stock_update_v2:staff,
  photo_admin_dashboard_stats_v2:admin,
  photo_admin_commission_report_v2:admin,
  photo_admin_catalogue_metadata_v2:admin,
  photo_ambassador_data_v2:ambassador,
  photo_ambassador_request_payout_v2:ambassador,
  photo_ambassador_admin_payouts_v2:admin,
  photo_ambassador_admin_resolve_payout_v2:admin,
  photo_publish_post_v2:admin,
};
// Staged RPCs kept disabled until Pavan deployment & coordinated permission cutover.
const stagedAtomicRpcs: Record<string,Access> = {
  photo_cart_mutate_item_v1:customer,
  photo_cart_remove_lines_v1:customer,
  photo_wishlist_mutate_v1:customer,
  photo_customer_state_update_details_v1:customer,
};
const photoPath=/^[0-9a-f-]{36}\/[a-zA-Z0-9._-]{1,200}$/;
export function classifyPortalResource(path:string,method:string):Access|undefined {
  if(!path.startsWith('/')||path.startsWith('//')||/[\\#\x00-\x1f]/.test(path))return;
  const pathname=path.split('?')[0]!;
  if(pathname.includes('%')||pathname.includes('..'))return;
  const rpc=pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
  if(rpc){
    if(method!=='POST')return undefined;
    if(Object.hasOwn(rpcs,rpc[1]!))return rpcs[rpc[1]!];
    if(process.env.ATOMIC_CART_WISHLIST_RPCS_ENABLED==='true'&&Object.hasOwn(stagedAtomicRpcs,rpc[1]!))return stagedAtomicRpcs[rpc[1]!];
    return undefined;
  }
  const table=pathname.match(/^\/rest\/v1\/([a-z0-9_]+)$/);
  if(table)return method==='GET'&&publicReads.includes(table[1]!)?'public':Object.hasOwn(tables,table[1]!)?tables[table[1]!]?.[method]:undefined;
  const storage=pathname.match(/^\/storage\/v1\/object\/(sign\/)?(photo-order-images|profile-avatars|photo-campus-posts)(?:\/(.+))?$/);
  if(!storage||path.includes('?'))return;
  const [,sign,bucket,object]=storage;
  if(sign&&method==='POST'&&object&&photoPath.test(object)){
    return bucket==='photo-order-images'?orderRoles:bucket==='profile-avatars'?everyone:['admin','ambassador'];
  }
  if(!sign&&method==='POST'&&object&&photoPath.test(object))return bucket==='photo-order-images'?customer:bucket==='profile-avatars'?everyone:admin;
  if(!sign&&method==='DELETE'&&!object)return bucket==='photo-order-images'?customer:bucket==='profile-avatars'?everyone:admin;
  return undefined;
}
function gateway(req:Request){const a=process.env.PORTAL_GATEWAY_KEY,b=req.get('x-mp-gateway-key');if(!a||a.length<32||!b)return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
const reply=(res:Response,status:number,message:string)=>{res.status(status).set('Cache-Control','private, no-store').json({message});};
export function createPortalDataRouter(config:EnvConfig,supabaseClient:SupabaseClient|null){
 const router=Router();
 router.use((req,res,next)=>{if(!gateway(req)){reply(res,403,'Gateway access required.');return;}next();});
 router.use(rateLimit({windowMs:60000,limit:600,standardHeaders:'draft-7',legacyHeaders:false,keyGenerator:req=>createHash('sha256').update(req.get('authorization')||'public-portal-data').digest('hex')}));
 // Dedicated read-only endpoint for public catalogue & website image metadata ONLY.
 // Uses bounded single-flight TTL cache (public metadata only; never private customer data).
 // Never exposes private customer photo buckets or arbitrary database access.
 const catalogueImagesClient=createChatbotPersistenceClient();
 const PUBLIC_IMG_CACHE_TTL_MS=60_000;
 const PUBLIC_IMG_CACHE_MAX_ENTRIES=8;
 const catalogueImageCache=new Map<string,{expiresAt:number;data:unknown[]}>();
 const catalogueImagePending=new Map<string,Promise<unknown[]>>();
 router.get('/catalogue-images',asyncHandler(async(req:Request,res:Response)=>{
   if(!catalogueImagesClient){reply(res,503,'Catalogue image metadata service unavailable.');return;}
   const rawLimit=Number(req.query.limit??500);
   const rawOffset=Number(req.query.offset??0);
   const limit=Number.isInteger(rawLimit)&&rawLimit>=1&&rawLimit<=500?rawLimit:500;
   const offset=Number.isInteger(rawOffset)&&rawOffset>=0&&rawOffset<=10000?rawOffset:0;
   const cacheKey=`${offset}:${limit}`;
   const cached=catalogueImageCache.get(cacheKey);
   if(cached&&Date.now()<cached.expiresAt){
     res.status(200).set('Cache-Control','public, max-age=300, s-maxage=300').json(cached.data);
     return;
   }
   let flight=catalogueImagePending.get(cacheKey);
   if(!flight){
     flight=(async()=>{
       const {data,error}=await catalogueImagesClient
         .from('photo_images')
         .select('id,entity_id,variant_sku,bucket_name,storage_path,is_primary,display_order')
         .eq('is_active',true)
         .in('bucket_name',['catalogue-images','website-media'])
         .order('entity_id',{ascending:true})
         .order('variant_sku',{ascending:true,nullsFirst:true})
         .order('display_order',{ascending:true})
         .order('id',{ascending:true})
         .range(offset,offset+limit-1);
       if(error||!Array.isArray(data)){throw new Error('catalogue_images_unavailable');}
       if(catalogueImageCache.size>=PUBLIC_IMG_CACHE_MAX_ENTRIES){
         const oldest=catalogueImageCache.keys().next().value;
         if(oldest!==undefined)catalogueImageCache.delete(oldest);
       }
       catalogueImageCache.set(cacheKey,{expiresAt:Date.now()+PUBLIC_IMG_CACHE_TTL_MS,data});
       return data;
     })().finally(()=>{catalogueImagePending.delete(cacheKey);});
     catalogueImagePending.set(cacheKey,flight);
   }
   try{
     const data=await flight;
     res.status(200).set('Cache-Control','public, max-age=300, s-maxage=300').json(data);
   }catch{
     reply(res,503,'Catalogue image metadata unavailable.');
   }
 }));
 router.use(express.raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}));
 router.all('/',asyncHandler(async(req:Request,res:Response)=>{
   const path=typeof req.query.path==='string'?req.query.path:'';
   const method=req.method.toUpperCase(),access=classifyPortalResource(path,method);
   if(!access){reply(res,403,'Resource or method not permitted.');return;}
   const project=config.supabase.url,key=config.supabase.publishableKey;
   if(!project||!key||!supabaseClient){reply(res,503,'Database service unavailable.');return;}
   const bearer=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1],portal=req.get('x-mp-portal') as Role|undefined;
   if(bearer){
     if(!portal||!everyone.includes(portal)){reply(res,403,'Portal role required.');return;}
     const verified=await supabaseClient.auth.getUser(bearer);
     if(verified.error||!verified.data.user){reply(res,401,'Session expired. Please sign in.');return;}
     const scoped=createRequestScopedSupabaseClient(config,bearer);
     const result=await scoped?.rpc('photo_verify_portal_v3',{p_portal:portal});
     if(result?.error||result?.data?.role!==portal||!result.data.profile?.active||result.data.profile.id!==verified.data.user.id){reply(res,403,'Portal access denied.');return;}
     if(access!=='public'&&!access.includes(portal)){reply(res,403,'Insufficient permissions.');return;}
   }else if(access!=='public'){reply(res,401,'Sign in required.');return;}
   const contentType=req.get('content-type')||'application/json',prefer=req.get('prefer');
   const headers:Record<string,string>={apikey:key,'Content-Type':contentType,...(bearer?{Authorization:'Bearer '+bearer}:{}),...(prefer?{Prefer:prefer}:{})};
   const body=method==='GET'||method==='HEAD'?undefined:Buffer.isBuffer(req.body)?new Uint8Array(req.body):req.body===undefined?undefined:JSON.stringify(req.body);
   if(path.startsWith('/storage/v1/object/')&&!path.includes('/sign/')&&method==='POST'){
     if(!Buffer.isBuffer(req.body)||req.body.length<1||req.body.length>5242880||!['image/jpeg','image/png','image/webp'].includes(contentType)){reply(res,400,'Invalid photo upload.');return;}
     const detected=detectImageFormatFromBuffer(req.body);if(!detected||contentType!=='image/'+detected){reply(res,400,'Photo signature does not match its image type.');return;}
   }
   try {
     const upstream=await fetch(project+path,{method,headers,body,signal:AbortSignal.timeout(20000),redirect:'error'});
     res.status(upstream.status).set('Cache-Control','private, no-store');
     const t=upstream.headers.get('Content-Type');if(t)res.set('Content-Type',t);
     const retry=upstream.headers.get('Retry-After');if(retry)res.set('Retry-After',retry);
     if(upstream.status===204||upstream.status===304){res.end();return;}
     res.send(Buffer.from(await upstream.arrayBuffer()));
   }catch{reply(res,503,'Database request temporarily unavailable.');}
 }));
 return router;
}
