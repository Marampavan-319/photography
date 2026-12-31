// Existing tested Pavan contract, executed in the Express service.
type PortalRequest=Omit<Request,"json"> & {json():Promise<any>};
type PortalFetchInit=NonNullable<Parameters<typeof globalThis.fetch>[1]>;
type PortalFetchResponse=Omit<Response,"json"> & {json():Promise<any>};
const fetch=async(input:Parameters<typeof globalThis.fetch>[0],init?:PortalFetchInit):Promise<PortalFetchResponse>=>globalThis.fetch(input,{...init,signal:init?.signal??AbortSignal.timeout(15000)}) as Promise<PortalFetchResponse>;
import {isConfiguredServiceRole} from "./server-supabase-key";
export async function PATCH(request:PortalRequest){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return Response.json({error:"Server account management is not configured."},{status:503});
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return Response.json({error:"Sign in required."},{status:401});
 const api=async(path:string,key:string,bearer:string,init:PortalFetchInit={})=>{
  const response=await fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json",...init.headers},});
  if(!response.ok)throw Error("Database request failed.");
  return response.json().catch(()=>null);
 };
 try{
  const user=await api("/auth/v1/user",anon,token).catch(()=>null);
  if(!user?.id)return Response.json({error:"Invalid session."},{status:401});
  const [roles,own]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token),api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token)]);
  const actor=roles[0];
  if(!actor?.active||!own[0]?.active||actor.role!=="admin")return Response.json({error:"Active Admin access required."},{status:403});
  const body=await request.json().catch(()=>null);
  if(!body||!["customer","ambassador","manufacturer"].includes(body.kind)||typeof body.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)||typeof body.active!=="boolean")return Response.json({error:"Invalid account status request."},{status:400});
  const {kind,id,active}=body;
  if(id.toLowerCase()===user.id.toLowerCase())return Response.json({error:"You cannot change your own access."},{status:403});
  if(kind==="manufacturer"&&actor.role!=="admin")return Response.json({error:"Admin access required."},{status:403});
  const staff=await api("/rest/v1/photo_v2_staff?select=role&user_id=eq."+id,secret,secret);
  if(kind!=="manufacturer"&&staff.length)return Response.json({error:"Staff accounts cannot be modified through customer or ambassador controls."},{status:403});
  if(kind==="manufacturer"&&staff[0]?.role!=="manufacturer")return Response.json({error:"Manufacturer not found."},{status:404});
  const table=kind==="customer"?"photo_profiles":kind==="ambassador"?"photo_ambassadors":"photo_v2_staff";
  const column=kind==="customer"?"id":"user_id";
  const filter=column+"=eq."+id+(kind==="manufacturer"?"&role=eq.manufacturer":"");
  const rows=await api("/rest/v1/"+table+"?"+filter+"&select="+column+",active",secret,secret,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({active})});
  if(rows?.length!==1||rows[0].active!==active)return Response.json({error:"Account not found or update not verified."},{status:404});
  return Response.json({ok:true,id,active},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Account status could not be updated."},{status:502});}
}
