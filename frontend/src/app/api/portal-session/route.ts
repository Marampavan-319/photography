import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { isConfiguredServiceRole } from "@/lib/server-supabase-key";
export const runtime="nodejs";
const portals=["customer","ambassador","manufacturer","admin"] as const;
type Portal=typeof portals[number];
type Stored={access_token:string;refresh_token:string;expires_at:number;client_session_id:string};
const cookieName=(p:Portal)=>"mp_secure_"+p+"_v1";
export async function POST(request:NextRequest){
 const origin=request.headers.get("origin");
 if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:"Origin not permitted."},{status:403});
 const payload=await request.json().catch(()=>null);
 if(!payload||!portals.includes(payload.portal)||!["login","register","restore","logout"].includes(payload.action))return NextResponse.json({error:"Invalid session request."},{status:400});
 const portal:Portal=payload.portal,action:string=payload.action,name=cookieName(portal);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const options={httpOnly:true,secure:process.env.NODE_ENV==="production"||request.nextUrl.protocol==="https:",sameSite:"strict" as const,path:"/api/portal-session",maxAge:604800};
 const reply=(body:unknown,status=200,session?:Stored|null)=>{
  const response=NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  if(session===null)response.cookies.set(name,"",{...options,maxAge:0});
  else if(session)response.cookies.set(name,Buffer.from(JSON.stringify(session)).toString("base64url"),options);
  return response;
 };
 if(!url||!key)return reply({error:"Session service unavailable."},503);
 const api=async(path:string,method:string,body:unknown,apiKey=key,bearer?:string)=>{
  const r=await fetch(url+path,{method,headers:{apikey:apiKey,...(bearer?{Authorization:"Bearer "+bearer}:{}),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(12000)});
  return {ok:r.ok,status:r.status,data:await r.json().catch(()=>null)};
 };
 let current:Stored|null=null;
 try{const raw=request.cookies.get(name)?.value;if(raw)current=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));}catch{}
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
    const renewed=await api("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:current.refresh_token});
    if(!renewed.ok){if(renewed.status>=500||renewed.status===429)return reply({error:"Session temporarily unavailable."},503);return reply({error:"Session expired. Please sign in."},401,null);}
    next={access_token:renewed.data.access_token,refresh_token:renewed.data.refresh_token,expires_at:renewed.data.expires_at,client_session_id:current.client_session_id};
   }
  }else{
   if(typeof payload.identifier!=="string"||typeof payload.password!=="string"||!payload.identifier.trim()||payload.identifier.length>320||payload.password.length<1||payload.password.length>128)return reply({error:"Check your login credentials."},400);
   let email=payload.identifier.trim();
   if(portal==="ambassador"){
    if(action!=="login"||!secret||!isConfiguredServiceRole(url,secret))return reply({error:"Ambassador authentication unavailable."},503);
    const username=email.toLowerCase();if(!/^[a-z][a-z0-9._-]{3,19}$/.test(username))return reply({error:"Incorrect username or password."},401);
    const found=await api("/rest/v1/photo_ambassadors?select=user_id,active&username=eq."+encodeURIComponent(username),"GET",undefined,secret,secret);
    if(!found.ok)return reply({error:"Ambassador authentication unavailable."},503);
    const amb=found.data?.[0];if(found.data?.length!==1||!amb?.active)return reply({error:"Incorrect username or password."},401);
    const p=await api("/rest/v1/photo_profiles?select=email,active&id=eq."+amb.user_id,"GET",undefined,secret,secret);
    if(!p.ok||!p.data?.[0]?.active)return reply({error:"Incorrect username or password."},401);
    email=p.data[0].email;
   }
   let auth;
   if(action==="register"){
    if(portal!=="customer"||email.toLowerCase().endsWith("@ambassador.mindful.test"))return reply({error:"Invalid Customer registration."},400);
    const name=typeof payload.name==="string"?payload.name.trim():"",phone=typeof payload.phone==="string"?payload.phone.trim():"";
    if(name.length<2||! /^[6-9]\d{9}$/.test(phone))return reply({error:"Enter a valid name and Indian mobile number."},400);
    const referral=typeof payload.referralCode==="string"?payload.referralCode.trim():"";
    auth=await api("/auth/v1/signup","POST",{email,password:payload.password,data:{name,phone,...(referral?{referral_code:referral}:{})}});
   }else auth=await api("/auth/v1/token?grant_type=password","POST",{email,password:payload.password});
   if(!auth.ok)return reply({error:portal==="ambassador"?"Incorrect username or password.":auth.data?.msg||auth.data?.message||auth.data?.error_description||"Authentication failed."},auth.status===429?429:auth.status>=500?503:401);
   if(!auth.data?.access_token||!auth.data?.refresh_token)return reply({error:"Check your email to verify registration before signing in."},400);
   next={access_token:auth.data.access_token,refresh_token:auth.data.refresh_token,expires_at:auth.data.expires_at,client_session_id:randomUUID()};
  }
  if(!next.access_token||!next.refresh_token||!Number.isFinite(next.expires_at))return reply({error:"Invalid session."},401,null);
  const verified=await api("/rest/v1/rpc/photo_verify_portal_v3","POST",{p_portal:portal},key,next.access_token);
  if(!verified.ok){if(verified.status>=500)return reply({error:"Role verification unavailable."},503);return reply({error:verified.data?.message||"Portal access denied."},403,null);}
  if(verified.data?.role!==portal||!verified.data?.profile?.active||!verified.data.profile.id)return reply({error:"Portal access denied."},403,null);
  // The persistent credential is HttpOnly. Existing direct Supabase data calls receive only a memory-only access token, never the refresh token.
  return reply({access_token:next.access_token,expires_at:next.expires_at,client_session_id:next.client_session_id,user:{id:verified.data.profile.id,email:verified.data.profile.email}},200,next);
 }catch{return reply({error:"Session service temporarily unavailable. Please retry."},503);}
}
