import express, { Router, type Request, type Response } from 'express';
import { timingSafeEqual, createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env';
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
  photo_update_customer_personal_details_v2:customer,
  photo_my_purchase_reviews_v2:customer,
  photo_save_purchase_review_v2:customer,
  photo_save_purchase_rating_review_v2:customer,
  photo_delete_purchase_review_v2:customer,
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
const photoPath=/^[0-9a-f-]{36}\/[a-zA-Z0-9._-]{1,200}$/;
export function classifyPortalResource(path:string,method:string):Access|undefined {
  if(!path.startsWith('/')||path.startsWith('//')||/[\\#\x00-\x1f]/.test(path))return;
  const pathname=path.split('?')[0]!;
  if(pathname.includes('%')||pathname.includes('..'))return;
  const rpc=pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
  if(rpc)return method==='POST'&&Object.hasOwn(rpcs,rpc[1]!)?rpcs[rpc[1]!]:undefined;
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
     // Distinguish upstream outages/timeouts from genuine credential or role denial.
     // An intermittent Supabase connection must not be translated to a logout.
     try {
       const verified=await supabaseClient.auth.getUser(bearer);
       if(verified.error){
         const status=verified.error.status;
         reply(res,status!==undefined&&[400,401,403].includes(status)?401:503,status!==undefined&&[400,401,403].includes(status)?'Session expired. Please sign in.':'Authentication service temporarily unavailable. Please retry.');return;
       }
       if(!verified.data.user){reply(res,503,'Authentication service temporarily unavailable. Please retry.');return;}
       const scoped=createRequestScopedSupabaseClient(config,bearer);
       const result=await scoped?.rpc('photo_verify_portal_v3',{p_portal:portal});
       if(!result){reply(res,503,'Role verification temporarily unavailable.');return;}
       if(result.error){
         const denied=result.error.code==='42501'||[401,403].includes(result.status);
         reply(res,denied?403:503,denied?'Portal access denied.':'Role verification temporarily unavailable. Please retry.');return;
       }
       if(!result.data?.role||!result.data?.profile?.id){reply(res,503,'Role verification temporarily unavailable.');return;}
       if(result.data.role!==portal||result.data.profile.active!==true||result.data.profile.id!==verified.data.user.id){reply(res,403,'Portal access denied.');return;}
       if(access!=='public'&&!access.includes(portal)){reply(res,403,'Insufficient permissions.');return;}
       if(path==='/rest/v1/rpc/photo_verify_portal_v3'&&method==='POST'){
         if(req.body?.p_portal!==portal){reply(res,403,'Portal access denied.');return;}
         res.set('Cache-Control','private, no-store').json(result.data);return;
       }
     }catch{reply(res,503,'Authentication or role verification temporarily unavailable. Please retry.');return;}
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
