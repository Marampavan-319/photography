// Existing tested Pavan contract, executed in the Express service.
type PortalRequest=Omit<Request,"json"> & {json():Promise<any>};
type PortalFetchInit=NonNullable<Parameters<typeof globalThis.fetch>[1]>;
type PortalFetchResponse=Omit<Response,"json"> & {json():Promise<any>};
const fetch=async(input:Parameters<typeof globalThis.fetch>[0],init?:PortalFetchInit):Promise<PortalFetchResponse>=>globalThis.fetch(input,{...init,signal:init?.signal??AbortSignal.timeout(15000)}) as Promise<PortalFetchResponse>;
import {isConfiguredServiceRole} from "./server-supabase-key";
type ProfileRow={id:string;name:string;email:string;phone:string;city:string;active:boolean;created_at:string};
type ApplicationRow={id:string;customer_id:string;full_name:string;phone:string;college:string|null;pincode:string|null;social:string;reason:string;experience:string;status:string;created_at:string;reviewed_at:string|null;review_notes:string|null};
type AmbassadorRow={user_id:string;application_id:string;username:string;referral_code:string;active:boolean;created_at:string;college:string|null;pincode:string|null;social_links:unknown;bio:string|null};
export async function GET(request:PortalRequest){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return Response.json({error:"Server ambassador directory is not configured."},{status:503});
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return Response.json({error:"Sign in required."},{status:401});
 const api=async(path:string,key:string,bearer:string)=>{
  const response=await fetch(url+path,{headers:{apikey:key,Authorization:"Bearer "+bearer},});
  if(!response.ok)throw Error("Database request failed.");
  return response.json();
 };
 try{
  const user=await api("/auth/v1/user",anon,token).catch(()=>null);
  if(!user?.id)return Response.json({error:"Invalid session."},{status:401});
  const [roles,own]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token),api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token)]);
  if(!roles[0]?.active||!own[0]?.active||roles[0].role!=="admin")return Response.json({error:"Active Admin access required."},{status:403});
  async function all<T>(path:string,order:string){
   const rows:T[]=[];
   for(let offset=0;;offset+=500){
    const page=await api(path+"&order="+order+"&limit=500&offset="+offset,secret!,secret!);
    rows.push(...page);if(page.length<500)return rows;
   }
  }
  const [accounts,apps,profiles]=await Promise.all([
   all<AmbassadorRow>("/rest/v1/photo_ambassadors?select=user_id,application_id,username,referral_code,active,created_at,college,pincode,social_links,bio","user_id"),
   all<ApplicationRow>("/rest/v1/photo_applications?select=id,customer_id,full_name,phone,college,pincode,social,reason,experience,status,created_at,reviewed_at,review_notes","created_at.desc,id"),
   all<ProfileRow>("/rest/v1/photo_profiles?select=id,name,email,phone,city,active","id")]);
  const byId=new Map(profiles.map(p=>[p.id,p]));
  const appById=new Map(apps.map(a=>[a.id,a]));
  const social=(v:unknown)=>typeof v==="string"?v:Array.isArray(v)?v.filter(x=>typeof x==="string").join("\n"):v&&typeof v==="object"?Object.values(v).filter(x=>typeof x==="string").join("\n"):"";
  const ambassadors=accounts.flatMap(a=>{
   const p=byId.get(a.user_id),app=appById.get(a.application_id);if(!p)return [];
   return [{id:a.user_id,name:p.name,email:app?byId.get(app.customer_id)?.email||p.email:p.email,username:a.username,phone:p.phone||"",city:p.city||"",college:a.college??app?.college??"",pincode:a.pincode??app?.pincode??"",social:social(a.social_links),bio:a.bio||"",referralCode:a.referral_code,active:!!(a.active&&p.active),approvedAt:a.created_at,applicationId:a.application_id}];
  });
  const date=(v:string|null)=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"";
  const applications=apps.map(a=>({id:a.id,customerId:a.customer_id,fullName:a.full_name,email:byId.get(a.customer_id)?.email||"",phone:a.phone,college:a.college||undefined,pincode:a.pincode||undefined,socialLinks:a.social,reason:a.reason,experience:a.experience||undefined,status:a.status,submittedAt:date(a.created_at),reviewedAt:a.reviewed_at?date(a.reviewed_at):undefined,reviewNotes:a.review_notes||undefined}));
  return Response.json({ambassadors,applications},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Ambassador directory could not be loaded."},{status:502});}
}

// Reviewing an application is an Admin operation. Conditional update prevents duplicate decisions.
export async function PATCH(request:PortalRequest){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return Response.json({error:"Server application management is not configured."},{status:503});
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return Response.json({error:"Sign in required."},{status:401});
 const api=async(path:string,key:string,bearer:string,init:PortalFetchInit={})=>{
  const r=await fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json",...init.headers},});
  if(!r.ok)throw Error("Database request failed.");return r.json().catch(()=>null);
 };
 try{
  const user=await api("/auth/v1/user",anon,token).catch(()=>null);
  if(!user?.id)return Response.json({error:"Invalid session."},{status:401});
  const [roles,own]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token),api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token)]);
  if(roles[0]?.role!=="admin"||!roles[0].active||!own[0]?.active)return Response.json({error:"Active Admin access required."},{status:403});
  const b=await request.json().catch(()=>null);
  if(!b||b.decision!=="Rejected"||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||typeof b.notes!=="string"||b.notes.length>1500)return Response.json({error:"Invalid rejection request."},{status:400});
  const rows=await api("/rest/v1/photo_applications?id=eq."+b.id+"&status=eq.Pending&select=id,status",secret,secret,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status:"Rejected",reviewed_at:new Date().toISOString(),review_notes:b.notes.trim()||null})});
  if(rows?.length!==1||rows[0].status!=="Rejected")return Response.json({error:"Application no longer pending. Refresh and try again."},{status:409});
  return Response.json({ok:true,id:b.id,status:"Rejected"},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Application rejection could not be saved."},{status:502});}
}

export async function POST(request:PortalRequest){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const reply=(data:unknown,status:number)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return reply({error:"Server provisioning is not configured."},503);
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return reply({error:"Sign in required."},401);
 const api=async(path:string,key:string,bearer:string,init:PortalFetchInit={})=>{
  const response=await fetch(url+path,{...init,headers:{apikey:key,Authorization:"Bearer "+bearer,"Content-Type":"application/json",...init.headers},signal:AbortSignal.timeout(15000)});
  return {ok:response.ok,status:response.status,data:await response.json().catch(()=>null)};
 };
 let createdId:string|null=null,applicationId:string|null=null;
 try{
  const actor=await api("/auth/v1/user",anon,token);
  if(!actor.ok||!actor.data?.id)return reply({error:"Invalid session."},401);
  const verified=await api("/rest/v1/rpc/photo_verify_portal_v3",anon,token,{method:"POST",body:JSON.stringify({p_portal:"admin"})});
  if(!verified.ok||verified.data?.role!=="admin"||!verified.data?.profile?.active)return reply({error:"Active Admin access required."},403);
  const b=await request.json().catch(()=>null);
  const username=typeof b?.username==="string"?b.username.trim().toLowerCase():"",referral=typeof b?.referralCode==="string"?b.referralCode.trim().toUpperCase():"",password=b?.password;
  if(typeof b?.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id)||! /^[a-z][a-z0-9._-]{3,19}$/.test(username)||! /^MP-[A-Z0-9]{6}$/.test(referral)||typeof password!=="string"||password.length<10||password.length>64||/\s/.test(password)||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||! /[^A-Za-z0-9]/.test(password))return reply({error:"Check username, referral code and password requirements."},400);
  applicationId=b.id;
  const [appResult,usernameResult,referenceResult]=await Promise.all([
   api("/rest/v1/photo_applications?id=eq."+b.id+"&select=id,customer_id,status,full_name,phone",secret,secret),
   api("/rest/v1/photo_ambassadors?select=user_id&username=eq."+encodeURIComponent(username),secret,secret),
   api("/rest/v1/photo_ambassadors?select=user_id&referral_code=eq."+encodeURIComponent(referral),secret,secret)
  ]);
  if(!appResult.ok||!usernameResult.ok||!referenceResult.ok)return reply({error:"Unable to verify account availability."},502);
  const app=appResult.data?.[0];if(!app||app.status!=="Pending")return reply({error:"Application is no longer pending."},409);
  if(usernameResult.data.length||referenceResult.data.length)return reply({error:"Username or referral code is already assigned."},409);
  const contact=await api("/rest/v1/photo_profiles?select=email,active&id=eq."+app.customer_id,secret,secret);
  if(!contact.ok||!contact.data?.[0]?.active)return reply({error:"Applicant account is unavailable."},409);
  const internalEmail=username+"@ambassador.mindful.test";
  const created=await api("/auth/v1/admin/users",secret,secret,{method:"POST",body:JSON.stringify({email:internalEmail,password,email_confirm:true,user_metadata:{name:app.full_name,phone:app.phone}})});
  if(!created.ok||!created.data?.id)return reply({error:created.status===422||created.status===409?"Username is unavailable. Choose another.":"Account could not be created."},created.status===422||created.status===409?409:502);
  createdId=created.data.id;
  const result=await api("/rest/v1/rpc/photo_admin_provision_ambassador_v2",secret,secret,{method:"POST",body:JSON.stringify({p_application_id:app.id,p_actor:actor.data.id,p_new_user:createdId,p_username:username,p_referral:referral})});
  if(!result.ok||result.data?.id!==createdId)throw Error("Provisioning was not confirmed.");
  return reply({ok:true,account:{id:createdId,name:app.full_name,email:contact.data[0].email,username,referralCode:referral}},200);
 }catch{
  // Only compensate an account created within this request. A committed or uncertain approval must not be deleted.
  if(createdId&&applicationId){
   try{
    const check=await api("/rest/v1/photo_ambassadors?select=user_id,application_id&user_id=eq."+createdId,secret,secret);
    if(check.ok&&Array.isArray(check.data)&&check.data.length===0){
     const removed=await api("/auth/v1/admin/users/"+createdId,secret,secret,{method:"DELETE"});
     if(!removed.ok)return reply({error:"Provisioning failed and cleanup could not be verified. Contact an administrator before retrying."},502);
     return reply({error:"Approval could not be completed. No Ambassador role was granted."},409);
    }
   }catch{}
   return reply({error:"Approval outcome could not be verified. Refresh the application before retrying."},502);
  }
  return reply({error:"Ambassador provisioning failed. Refresh the application before retrying."},502);
 }
}
