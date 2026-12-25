import { NextResponse } from "next/server";
import {isConfiguredServiceRole} from "@/lib/server-supabase-key";
type ProfileRow={id:string;name:string;email:string;phone:string;city:string;active:boolean;created_at:string};
type ApplicationRow={id:string;customer_id:string;full_name:string;phone:string;college:string|null;pincode:string|null;social:string;reason:string;experience:string;status:string;created_at:string;reviewed_at:string|null;review_notes:string|null};
type AmbassadorRow={user_id:string;application_id:string;username:string;referral_code:string;active:boolean;created_at:string;college:string|null;pincode:string|null;social_links:unknown;bio:string|null};
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return NextResponse.json({error:"Server customer directory is not configured."},{status:503});
 const token=request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return NextResponse.json({error:"Sign in required."},{status:401});
 const api=async(path:string,key:string,bearer:string)=>{
  const response=await fetch(url+path,{headers:{apikey:key,Authorization:"Bearer "+bearer},cache:"no-store"});
  if(!response.ok)throw Error("Database request failed.");
  return response.json();
 };
 try{
  const user=await api("/auth/v1/user",anon,token).catch(()=>null);
  if(!user?.id)return NextResponse.json({error:"Invalid session."},{status:401});
  const [roles,own]=await Promise.all([api("/rest/v1/photo_v2_staff?select=role,active&user_id=eq."+user.id,anon,token),api("/rest/v1/photo_profiles?select=active&id=eq."+user.id,anon,token)]);
  if(!roles[0]?.active||!own[0]?.active||roles[0].role!=="admin")return NextResponse.json({error:"Active Admin access required."},{status:403});
  async function all<T>(path:string,order:string){
   const rows:T[]=[];
   for(let offset=0;;offset+=500){
    const page=await api(path+"&order="+order+"&limit=500&offset="+offset,secret!,secret!);
    rows.push(...page);if(page.length<500)return rows;
   }
  }
  const [profiles,staff,ambassadors,applications]=await Promise.all([all<ProfileRow>("/rest/v1/photo_profiles?select=id,name,email,phone,city,active,created_at","id"),all<{user_id:string}>("/rest/v1/photo_v2_staff?select=user_id","user_id"),all<Pick<AmbassadorRow,"user_id"|"application_id">>("/rest/v1/photo_ambassadors?select=user_id,application_id","user_id"),all<Pick<ApplicationRow,"id"|"customer_id">>("/rest/v1/photo_applications?select=id,customer_id","id")]);
  const applicants=new Map(applications.map(a=>[a.id,a.customer_id]));const separateIds=ambassadors.filter(a=>applicants.get(a.application_id)!==a.user_id).map(a=>a.user_id);const staffIds=new Set([...staff.map(s=>s.user_id),...separateIds]);
  // Ambassadors originate from customer accounts; keep their customer history visible.
  const customers=profiles.filter(p=>!staffIds.has(p.id)).map(p=>({id:p.id,name:p.name,email:p.email,phone:p.phone||"",city:p.city||"",status:p.active?"Active":"Inactive",registeredAt:p.created_at}));
  return NextResponse.json({customers},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Customer directory could not be loaded."},{status:502});}
}
