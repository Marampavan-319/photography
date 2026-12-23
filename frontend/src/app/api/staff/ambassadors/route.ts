import { NextResponse } from "next/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return NextResponse.json({error:"Server ambassador directory is not configured."},{status:503});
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
  if(!roles[0]?.active||!own[0]?.active||!["admin","manufacturer"].includes(roles[0].role))return NextResponse.json({error:"Active staff access required."},{status:403});
  async function all(path:string,order:string){
   const rows:any[]=[];
   for(let offset=0;;offset+=500){
    const page=await api(path+"&order="+order+"&limit=500&offset="+offset,secret!,secret!);
    rows.push(...page);if(page.length<500)return rows;
   }
  }
  const [accounts,apps,profiles]=await Promise.all([
   all("/rest/v1/photo_ambassadors?select=user_id,application_id,referral_code,active,created_at,college,pincode,social_links,bio","user_id"),
   all("/rest/v1/photo_applications?select=id,customer_id,full_name,phone,college,pincode,social,reason,experience,status,created_at,reviewed_at,review_notes","created_at.desc,id"),
   all("/rest/v1/photo_profiles?select=id,name,email,phone,city,active","id")]);
  const byId=new Map(profiles.map(p=>[p.id,p]));
  const appById=new Map(apps.map(a=>[a.id,a]));
  const social=(v:unknown)=>typeof v==="string"?v:Array.isArray(v)?v.filter(x=>typeof x==="string").join("\n"):v&&typeof v==="object"?Object.values(v).filter(x=>typeof x==="string").join("\n"):"";
  const ambassadors=accounts.flatMap(a=>{
   const p=byId.get(a.user_id),app=appById.get(a.application_id);if(!p)return [];
   return [{id:a.user_id,name:p.name,email:p.email,phone:p.phone||"",city:p.city||"",college:a.college??app?.college??"",pincode:a.pincode??app?.pincode??"",social:social(a.social_links),bio:a.bio||"",referralCode:a.referral_code,active:!!(a.active&&p.active),approvedAt:a.created_at,applicationId:a.application_id}];
  });
  const date=(v:string)=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"";
  const applications=apps.map(a=>({id:a.id,customerId:a.customer_id,fullName:a.full_name,email:byId.get(a.customer_id)?.email||"",phone:a.phone,college:a.college||undefined,pincode:a.pincode||undefined,socialLinks:a.social,reason:a.reason,experience:a.experience||undefined,status:a.status,submittedAt:date(a.created_at),reviewedAt:a.reviewed_at?date(a.reviewed_at):undefined,reviewNotes:a.review_notes||undefined}));
  return NextResponse.json({ambassadors,applications},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Ambassador directory could not be loaded."},{status:502});}
}
