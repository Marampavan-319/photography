// Existing tested Pavan contract, executed in the Express service.
type PortalRequest=Omit<Request,"json"> & {json():Promise<any>};
type PortalFetchInit=NonNullable<Parameters<typeof globalThis.fetch>[1]>;
type PortalFetchResponse=Omit<Response,"json"> & {json():Promise<any>};
const fetch=async(input:Parameters<typeof globalThis.fetch>[0],init?:PortalFetchInit):Promise<PortalFetchResponse>=>globalThis.fetch(input,{...init,signal:init?.signal??AbortSignal.timeout(15000)}) as Promise<PortalFetchResponse>;
import {isConfiguredServiceRole} from "./server-supabase-key";
type ProfileRow={id:string;name:string;email:string;phone:string;city:string;active:boolean;created_at:string};
export async function GET(request:PortalRequest){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret||!isConfiguredServiceRole(url,secret))return Response.json({error:"Server customer directory is not configured."},{status:503});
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
  const [profiles,staff,ambassadors]=await Promise.all([all<ProfileRow>("/rest/v1/photo_profiles?select=id,name,email,phone,city,active,created_at","id"),all<{user_id:string}>("/rest/v1/photo_v2_staff?select=user_id","user_id"),all<{user_id:string}>("/rest/v1/photo_ambassadors?select=user_id","user_id")]);
  const staffIds=new Set([...staff.map(s=>s.user_id),...ambassadors.map(a=>a.user_id)]);
  // Customer Management lists Customer-only accounts. Ambassador history is retained separately.
  const customers=profiles.filter(p=>!staffIds.has(p.id)).map(p=>({id:p.id,name:p.name,email:p.email,phone:p.phone||"",city:p.city||"",status:p.active?"Active":"Inactive",registeredAt:p.created_at}));
  return Response.json({customers},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Customer directory could not be loaded."},{status:502});}
}
