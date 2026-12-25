import { NextResponse } from "next/server";
import { isConfiguredServiceRole } from "@/lib/server-supabase-key";
export const runtime="nodejs";
export async function POST(request:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const reply=(data:unknown,status:number)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return reply({error:"Ambassador sign-in is unavailable."},503);
 const invalid=()=>reply({error:"Incorrect username or password."},401);
 const input=await request.json().catch(()=>null);
 const username=typeof input?.username==="string"?input.username.trim().toLowerCase():"";
 if(!/^[a-z][a-z0-9._-]{3,19}$/.test(username)||typeof input?.password!=="string"||input.password.length<1||input.password.length>128)return invalid();
 const api=async(path:string,key:string,bearer:string,init:RequestInit={})=>fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json"},cache:"no-store",signal:AbortSignal.timeout(12000)});
 try{
  const mapping=await api("/rest/v1/photo_ambassadors?select=user_id,active&username=eq."+encodeURIComponent(username),secret,secret);
  if(!mapping.ok)return reply({error:"Ambassador sign-in is unavailable. Please retry."},503);
  const accounts=await mapping.json();if(accounts.length!==1||!accounts[0].active)return invalid();
  const id=accounts[0].user_id;
  const p=await api("/rest/v1/photo_profiles?select=email,active&id=eq."+id,secret,secret);
  if(!p.ok)return reply({error:"Ambassador sign-in is unavailable. Please retry."},503);
  const profiles=await p.json();if(profiles.length!==1||!profiles[0].active)return invalid();
  const auth=await api("/auth/v1/token?grant_type=password",anon,anon,{method:"POST",body:JSON.stringify({email:profiles[0].email,password:input.password})});
  if(auth.status===429)return reply({error:"Too many sign-in attempts. Please wait and retry."},429);
  if(auth.status>=500)return reply({error:"Authentication is temporarily unavailable."},503);
  if(!auth.ok)return invalid();
  const session=await auth.json();if(!session.access_token||session.user?.id!==id)return invalid();
  const verified=await api("/rest/v1/rpc/photo_verify_portal_v3",anon,session.access_token,{method:"POST",body:JSON.stringify({p_portal:"ambassador"})});
  if(!verified.ok)return invalid();
  const role=await verified.json();if(role.role!=="ambassador"||role.profile?.id!==id||!role.profile?.active)return invalid();
  return reply(session,200);
 }catch{return reply({error:"Ambassador sign-in is temporarily unavailable. Please retry."},503);}
}
