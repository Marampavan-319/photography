// Existing tested Pavan contract, executed in the Express service.
type PortalRequest=Omit<Request,"json"> & {json():Promise<any>};
type PortalFetchInit=NonNullable<Parameters<typeof globalThis.fetch>[1]>;
type PortalFetchResponse=Omit<Response,"json"> & {json():Promise<any>};
const fetch=async(input:Parameters<typeof globalThis.fetch>[0],init?:PortalFetchInit):Promise<PortalFetchResponse>=>globalThis.fetch(input,{...init,signal:init?.signal??AbortSignal.timeout(15000)}) as Promise<PortalFetchResponse>;
import {isConfiguredServiceRole} from "./server-supabase-key";
function config(){const url=process.env.SUPABASE_URL, anon=process.env.SUPABASE_PUBLISHABLE_KEY, secret=process.env.SUPABASE_SERVICE_ROLE_KEY; if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))throw Error("Private server credential is missing or incorrect. Configure the Pavan service-role key."); return {url,anon,secret};}
async function api(path:string,key:string,bearer:string,init:PortalFetchInit={}){const {url}=config();const r=await fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json",...init.headers},});const data=await r.json().catch(()=>null);if(!r.ok) throw Error(data?.message||data?.msg||"Supabase request failed.");return data;}
export async function POST(request:PortalRequest){try{
 const {anon,secret}=config();const token=request.headers.get("authorization")?.replace(/^Bearer /,"");if(!token)return Response.json({error:"Sign in required."},{status:401});
 const user=await api("/auth/v1/user",anon,token);
 const roles=await api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token);
 const own=await api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token);
 if(roles[0]?.role!=="admin"||!roles[0].active||!own[0]?.active)return Response.json({error:"Admin access required."},{status:403});
 const {name,email,phone,password}=await request.json();
 if(typeof name!=="string"||name.trim().length<2||typeof email!=="string"||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=="string"||password.length<10||password.length>64)return Response.json({error:"Check account details and password."},{status:400});
 const created=await api("/auth/v1/admin/users",secret,secret,{method:"POST",body:JSON.stringify({email,password,email_confirm:true,user_metadata:{name:name.trim(),phone:typeof phone==="string"?phone.trim():""}})});
 try{ await api("/rest/v1/photo_v2_staff",secret,secret,{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({user_id:created.id,role:"manufacturer",active:true})});}
 catch(e){ // Only delete a newly-created account from this exact request; never an existing account.
  await api("/auth/v1/admin/users/"+created.id,secret,secret,{method:"DELETE"}).catch(()=>{});throw e;
 }
 return Response.json({account:{id:created.id,name,email,phone:phone||"",active:true,createdAt:created.created_at}});
 }catch(e){return Response.json({error:(e as Error).message},{status:400});}}


export async function GET(request:PortalRequest){try{const {anon,secret}=config();const token=request.headers.get("authorization")?.replace(/^Bearer /,"");if(!token)return Response.json({error:"Sign in required."},{status:401});const u=await api("/auth/v1/user",anon,token);const roles=await api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+u.id,anon,token);if(roles[0]?.role!=="admin"||!roles[0].active)return Response.json({error:"Admin access required."},{status:403});const staff=await api("/rest/v1/photo_v2_staff?role=eq.manufacturer&select=user_id,active",secret,secret);const list=await Promise.all(staff.map(async(s:{user_id:string;active:boolean})=>{const profile=await api("/rest/v1/photo_profiles?select=id,name,email,phone,created_at&id=eq."+s.user_id,secret,secret);const p=profile[0];return {id:s.user_id,name:p?.name||"",email:p?.email||"",phone:p?.phone||"",active:s.active,createdAt:p?.created_at||"",password:""};}));return Response.json({accounts:list});}catch(e){return Response.json({error:(e as Error).message},{status:400});}}
