import { Router, type Request, type Response } from 'express';
import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import type { EnvConfig } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { rateLimit } from 'express-rate-limit';
// Server-route-only validation. Never import this module into a client component.
function isConfiguredServiceRole(url:string|undefined,key:string|undefined){if(!url||!key)return false;try{if(key.startsWith("sb_secret_"))return true;const claims=JSON.parse(Buffer.from(key.split(".")[1]??"","base64url").toString("utf8"));return claims.role==="service_role"&&claims.ref===new URL(url).hostname.split(".")[0]&&(!claims.exp||claims.exp>Date.now()/1000);}catch{return false;}}

const portals=['customer','ambassador','manufacturer','admin'] as const;
type Portal=typeof portals[number];
type Stored={access_token:string;refresh_token:string;expires_at:number;client_session_id:string};
type TokenReply={access_token?:string;refresh_token?:string;expires_at?:number;msg?:string;message?:string;error_description?:string};
type VerifiedReply={role?:string;profile?:{id?:string;email?:string;active?:boolean;name?:string;phone?:string;city?:string;created_at?:string;avatar_path?:string;address?:string};ambassador?:{referral_code?:string;college?:string;pincode?:string;social_links?:unknown;bio?:string}|null;message?:string;code?:string};
type AmbassadorLookup={user_id:string;active:boolean;profile:{email:string;active:boolean}|null};
function temporary(status:number){return status===0||status===408||status===425||status===429||status>=500;}
function validToken(value:TokenReply|null):value is Required<Pick<TokenReply,"access_token"|"refresh_token"|"expires_at">>&TokenReply{return !!value&&typeof value.access_token==="string"&&typeof value.refresh_token==="string"&&typeof value.expires_at==="number"&&Number.isFinite(value.expires_at);}
function trustedGateway(req:Request):boolean { const expected=process.env.PORTAL_GATEWAY_KEY, provided=req.get('x-mp-gateway-key'); if(!expected||expected.length<32||!provided)return false;const a=Buffer.from(expected),b=Buffer.from(provided);return a.length===b.length&&timingSafeEqual(a,b); }
export function createPortalSessionRouter(config:EnvConfig){
 const router=Router();
 const limiter=rateLimit({windowMs:config.rateLimitWindowMs,limit:config.authRateLimitMaxRequests,standardHeaders:"draft-7",legacyHeaders:false,keyGenerator:req=>createHash("sha256").update(String(req.body?.payload?.portal||"")+":"+String(req.body?.payload?.identifier||"").toLowerCase()).digest("hex")});
 router.post('/',(req,res,next)=>{if(!trustedGateway(req)){res.status(403).json({body:{error:'Gateway access required.'}});return;}if(['login','register'].includes(req.body?.payload?.action)){limiter(req,res,next);return;}next();},asyncHandler(async(req:Request,res:Response)=>{
 const payload=req.body?.payload;
 if(!payload||!portals.includes(payload.portal)||!['login','register','restore','logout'].includes(payload.action)){res.status(400).json({body:{error:'Invalid session request.'}});return;}
 const portal:Portal=payload.portal,action:string=payload.action;
 const url=config.supabase.url,key=config.supabase.publishableKey,secret=config.supabase.serviceRoleKey;
 const reply=(body:unknown,status=200,session?:Stored|null)=>{res.status(status).set('Cache-Control','private, no-store').json({body,session});};
 if(!url||!key)return reply({error:"Session service unavailable."},503);
 const api=async<T=Record<string,unknown>>(path:string,method:string,body:unknown,apiKey=key,bearer?:string)=>{
  const r=await fetch(url+path,{method,headers:{apikey:apiKey,...(bearer?{Authorization:"Bearer "+bearer}:{}),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  return {ok:r.ok,status:r.status,data:await r.json().catch(()=>null) as T|null};
 };
 const current:Stored|null = req.body?.session ?? null;
 try{
  if(action==="logout"){
   if(payload.remote&&current?.access_token)await api("/auth/v1/logout?scope=local","POST",undefined,key,current.access_token).catch(()=>null);
   return reply({ok:true},200,null);
  }
  let next:Stored;
  if(action==="restore"){
   if(!current?.access_token||!current.refresh_token||!current.client_session_id)return reply({error:"No session."},401,null);
   if(current.expires_at>Date.now()/1000+60)next=current;
   else{
    const renewed=await api<TokenReply>("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:current.refresh_token});
    if(!renewed.ok){if(temporary(renewed.status)||![400,401,403].includes(renewed.status))return reply({error:"Session temporarily unavailable."},503);return reply({error:"Session expired. Please sign in."},401,null);}
    if(!validToken(renewed.data))return reply({error:"Session temporarily unavailable. Please retry."},503);
    next={access_token:renewed.data.access_token,refresh_token:renewed.data.refresh_token,expires_at:renewed.data.expires_at,client_session_id:current.client_session_id};
   }
  }else{
   if(typeof payload.identifier!=="string"||typeof payload.password!=="string"||!payload.identifier.trim()||payload.identifier.length>320||payload.password.length<1||payload.password.length>128)return reply({error:"Check your login credentials."},400);
   let email=payload.identifier.trim();
   if(portal==="ambassador"){
    if(action!=="login"||!secret||!isConfiguredServiceRole(url,secret))return reply({error:"Ambassador authentication unavailable."},503);
    const username=email.toLowerCase();if(!/^[a-z][a-z0-9._-]{3,19}$/.test(username))return reply({error:"Incorrect username or password."},401);
    // The verified FK photo_ambassadors.user_id -> photo_profiles.id permits one joined lookup.
    const found=await api<AmbassadorLookup[]>("/rest/v1/photo_ambassadors?select=user_id,active,profile:photo_profiles!photo_ambassadors_user_id_fkey(email,active)&username=eq."+encodeURIComponent(username),"GET",undefined,secret,secret);
    if(!found.ok)return reply({error:"Ambassador authentication temporarily unavailable. Please retry."},503);
    const amb=found.data?.[0];if(found.data?.length!==1||!amb?.active||!amb.profile?.active||!amb.profile.email)return reply({error:"Incorrect username or password."},401);
    email=amb.profile.email;
   }
   let auth;
   if(action==="register"){
    if(portal!=="customer"||email.toLowerCase().endsWith("@ambassador.mindful.test"))return reply({error:"Invalid Customer registration."},400);
    const name=typeof payload.name==="string"?payload.name.trim():"",phone=typeof payload.phone==="string"?payload.phone.trim():"";
    if(name.length<2||! /^[6-9]\d{9}$/.test(phone))return reply({error:"Enter a valid name and Indian mobile number."},400);
    const referral=typeof payload.referralCode==="string"?payload.referralCode.trim():"";
    auth=await api<TokenReply>("/auth/v1/signup","POST",{email,password:payload.password,data:{name,phone,...(referral?{referral_code:referral}:{})}});
   }else auth=await api<TokenReply>("/auth/v1/token?grant_type=password","POST",{email,password:payload.password});
   if(!auth.ok){
    if(temporary(auth.status))return reply({error:auth.status===429?"Too many attempts. Please wait and retry.":"Connection to authentication service is temporarily unavailable. Please retry."},auth.status===429?429:503);
    return reply({error:portal==="ambassador"?"Incorrect username or password.":auth.data?.msg||auth.data?.message||auth.data?.error_description||"Authentication failed."},401);
   }
   if(!validToken(auth.data))return reply({error:"Check your email to verify registration before signing in."},400);
   next={access_token:auth.data.access_token,refresh_token:auth.data.refresh_token,expires_at:auth.data.expires_at,client_session_id:randomUUID()};
  }
  if(!next.access_token||!next.refresh_token||!Number.isFinite(next.expires_at))return reply({error:"Invalid session."},401,null);
  // Preserve a rotated refresh credential if the role service is temporarily unavailable.
  // It is never returned to browser JavaScript or treated as proof of verified access.
  const retrySession=action==="restore"&&next!==current?next:undefined;
  let verified;
  try{verified=await api<VerifiedReply>("/rest/v1/rpc/photo_verify_portal_v3","POST",{p_portal:portal},key,next.access_token);}
  catch{return reply({error:"Role verification temporarily unavailable. Please retry."},503,retrySession);}
  const deniedSession=action==="restore"?null:undefined;
  if(!verified.ok){
   if(temporary(verified.status)||![401,403].includes(verified.status))return reply({error:"Role verification temporarily unavailable. Please retry."},503,retrySession);
   return reply({error:verified.data?.message||"Portal access denied."},403,deniedSession);
  }
  if(!verified.data?.profile?.id||!verified.data?.role)return reply({error:"Role verification temporarily unavailable. Please retry."},503,retrySession);
  if(verified.data.role!==portal||verified.data.profile.active!==true)return reply({error:"Portal access denied."},403,deniedSession);
  // The persistent credential is HttpOnly. Existing direct Supabase data calls receive only a memory-only access token, never the refresh token.
  return reply({access_token:next.access_token,expires_at:next.expires_at,client_session_id:next.client_session_id,user:{id:verified.data.profile.id,email:verified.data.profile.email},verification:verified.data},200,next);
 }catch{return reply({error:"Session service temporarily unavailable. Please retry."},503);}
 }));return router;
}