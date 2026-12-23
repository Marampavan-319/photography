import { NextResponse } from "next/server";
export const runtime="nodejs";
export async function PATCH(request:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return NextResponse.json({error:"Server account management is not configured."},{status:503});
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return NextResponse.json({error:"Sign in required."},{status:401});
 const api=async(path:string,key:string,bearer:string,init:RequestInit={})=>{
  const response=await fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json",...init.headers},cache:"no-store"});
  if(!response.ok)throw Error("Database request failed.");
  return response.json().catch(()=>null);
 };
 try{
  const user=await api("/auth/v1/user",anon,token).catch(()=>null);
  if(!user?.id)return NextResponse.json({error:"Invalid session."},{status:401});
  const [roles,own]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token),api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token)]);
  const actor=roles[0];
  if(!actor?.active||!own[0]?.active||!["admin","manufacturer"].includes(actor.role))return NextResponse.json({error:"Active staff access required."},{status:403});
  const body=await request.json().catch(()=>null);
  if(!body||!["customer","ambassador","manufacturer"].includes(body.kind)||typeof body.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)||typeof body.active!=="boolean")return NextResponse.json({error:"Invalid account status request."},{status:400});
  const {kind,id,active}=body;
  if(id.toLowerCase()===user.id.toLowerCase())return NextResponse.json({error:"You cannot change your own access."},{status:403});
  if(kind==="manufacturer"&&actor.role!=="admin")return NextResponse.json({error:"Admin access required."},{status:403});
  const [staff,legacy]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role&user_id=eq."+id,secret,secret),api("/rest/v1/photo_staff?select=user_id&user_id=eq."+id,secret,secret)]);
  if(kind!=="manufacturer"&&(staff.length||legacy.length))return NextResponse.json({error:"Staff accounts cannot be modified through customer or ambassador controls."},{status:403});
  if(kind==="manufacturer"&&staff[0]?.role!=="manufacturer")return NextResponse.json({error:"Manufacturer not found."},{status:404});
  const table=kind==="customer"?"photo_profiles":kind==="ambassador"?"photo_ambassadors":"photo_v2_staff";
  const column=kind==="customer"?"id":"user_id";
  const filter=column+"=eq."+id+(kind==="manufacturer"?"&role=eq.manufacturer":"");
  const rows=await api("/rest/v1/"+table+"?"+filter+"&select="+column+",active",secret,secret,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({active})});
  if(rows?.length!==1||rows[0].active!==active)return NextResponse.json({error:"Account not found or update not verified."},{status:404});
  return NextResponse.json({ok:true,id,active},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Account status could not be updated."},{status:502});}
}
