import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { isTrustedBffOrigin } from "@/lib/bff-origin";
export const runtime="nodejs";
const portals=["customer","ambassador","manufacturer","admin"] as const;
type Portal=typeof portals[number];
type Stored={access_token:string;refresh_token:string;expires_at:number;client_session_id:string};
const cookieName=(p:Portal)=>"mp_secure_"+p+"_v1";
export async function POST(request:NextRequest){
 if(!isTrustedBffOrigin(request.headers.get("origin"),request.nextUrl.origin))return NextResponse.json({error:"Origin not permitted."},{status:403});
 const payload=await request.json().catch(()=>null);
 if(!payload||!portals.includes(payload.portal)||!["login","register","restore","logout"].includes(payload.action))return NextResponse.json({error:"Invalid session request."},{status:400});
 const portal:Portal=payload.portal,name=cookieName(portal);
 const isSecure=process.env.NODE_ENV==="production"||request.nextUrl.protocol==="https:";
 // Least-privilege cookie path: only the customer session cookie is scoped to /api so
 // /api/chatbot can verify authenticated customer identity. Staff cookies stay locked
 // to /api/portal-session.
 const cookiePath=portal==="customer"?"/api":"/api/portal-session";
 const options={httpOnly:true,secure:isSecure,sameSite:"strict" as const,path:cookiePath,maxAge:604800};
 const welcomeCookieOptions={httpOnly:true,secure:isSecure,sameSite:"strict" as const,path:"/api/chatbot",maxAge:0};
 const endpoint=process.env.BACKEND_API_URL, gatewayKey=process.env.PORTAL_GATEWAY_KEY;
 if(!endpoint||!gatewayKey)return NextResponse.json({error:"Backend session service unavailable."},{status:503});
 let current:Stored|null=null; try{const raw=request.cookies.get(name)?.value;if(raw)current=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));}catch{}
 try {
  const forwarded=await fetch(endpoint.replace(/\/$/,"")+"/portal-session",{method:"POST",headers:{"Content-Type":"application/json","X-MP-Gateway-Key":gatewayKey},body:JSON.stringify({payload,session:current}),cache:"no-store",signal:AbortSignal.timeout(25000)});
  const result=await forwarded.json().catch(()=>null);
  if(!result||!result.body)return NextResponse.json({error:forwarded.status===429?"Too many authentication attempts. Please retry.":"Backend session service unavailable."},{status:forwarded.status===429?429:503});
  const publicBody={...result.body};delete publicBody.access_token;delete publicBody.refresh_token;
  if(result.session&&forwarded.ok&&typeof result.session.access_token==="string")publicBody.session_handle=createHash("sha256").update(result.session.access_token).digest("hex");
  const response=NextResponse.json(publicBody,{status:forwarded.status,headers:{"Cache-Control":"private, no-store"}});
  if(result.session===null){
   response.cookies.set(name,"",{...options,maxAge:0});
   if(portal==="customer"){
    response.cookies.set(name,"",{...options,path:"/api/portal-session",maxAge:0});
    response.cookies.set("mp_chat_welcome_seen_v1","",welcomeCookieOptions);
   }
  }
  else if(result.session&&forwarded.ok){
   response.cookies.set(name,Buffer.from(JSON.stringify(result.session)).toString("base64url"),options);
   if(portal==="customer"){
    response.cookies.set(name,"",{...options,path:"/api/portal-session",maxAge:0});
    if(payload.action==="login"||payload.action==="register"){
     response.cookies.set("mp_chat_welcome_seen_v1","",welcomeCookieOptions);
    }
   }
  }
  return response;
 }catch{return NextResponse.json({error:"Backend session service temporarily unavailable. Please retry."},{status:503});}
}
