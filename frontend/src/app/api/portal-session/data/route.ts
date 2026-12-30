import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { isTrustedBffOrigin } from "@/lib/bff-origin";
export const runtime="nodejs";
const roles=["customer","ambassador","manufacturer","admin"];
async function gateway(request:NextRequest){
 if(!isTrustedBffOrigin(request.headers.get("origin"),request.nextUrl.origin))return NextResponse.json({message:"Origin not permitted."},{status:403});
 const path=request.nextUrl.searchParams.get("path"),portal=request.nextUrl.searchParams.get("portal"),authenticated=request.nextUrl.searchParams.get("auth")==="1";
 if(!path||!portal||!roles.includes(portal))return NextResponse.json({message:"Invalid data request."},{status:400});
 const endpoint=process.env.BACKEND_API_URL,gatewayKey=process.env.PORTAL_GATEWAY_KEY;
 if(!endpoint||!gatewayKey)return NextResponse.json({message:"Backend data service unavailable."},{status:503});
 let token:string|undefined;
 if(authenticated){try{const raw=request.cookies.get("mp_secure_"+portal+"_v1")?.value;if(raw){const session=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));if(typeof session.access_token==="string")token=session.access_token;}}catch{}if(!token)return NextResponse.json({message:"Sign in required."},{status:401});const handle=request.headers.get("x-mp-session-handle");if(handle!==createHash("sha256").update(token).digest("hex"))return NextResponse.json({message:"Session changed. Please retry."},{status:409});}
 try{
   const method=request.method,contentType=request.headers.get("content-type")||"application/json",prefer=request.headers.get("prefer");
   const payload=method==="GET"||method==="HEAD"?undefined:await request.arrayBuffer();
   if(payload&&payload.byteLength>6*1024*1024)return NextResponse.json({message:"Request too large."},{status:413});
   const headers:Record<string,string>={"Content-Type":contentType,"X-MP-Gateway-Key":gatewayKey,"X-MP-Portal":portal,...(token?{Authorization:"Bearer "+token}:{}),...(prefer?{Prefer:prefer}:{})};
   const response=await fetch(endpoint.replace(/\/$/,"")+"/portal-data?path="+encodeURIComponent(path),{method,headers,body:payload,cache:"no-store",signal:AbortSignal.timeout(25000)});
   const h=new Headers({"Cache-Control":"private, no-store"});
   for(const k of ["Content-Type","Retry-After"]){const v=response.headers.get(k);if(v)h.set(k,v);}
   return new NextResponse(response.status===204||response.status===304?null:await response.arrayBuffer(),{status:response.status,headers:h});
 }catch{return NextResponse.json({message:"Backend data service temporarily unavailable."},{status:503});}
}
export {gateway as GET,gateway as POST,gateway as PATCH,gateway as PUT,gateway as DELETE};
