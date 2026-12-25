import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { forwardStaffRequest } from "@/lib/server-staff-gateway";
export const runtime="nodejs";
async function staff(request:NextRequest){
 const resource=request.nextUrl.searchParams.get("resource");
 if(!resource||!["ambassadors","customers","account-status","manufacturers"].includes(resource))return NextResponse.json({error:"Staff API not found."},{status:404});
 let token:string|undefined;
 try{const raw=request.cookies.get("mp_secure_admin_v1")?.value;if(raw){const session=JSON.parse(Buffer.from(raw,"base64url").toString("utf8"));if(typeof session.access_token==="string")token=session.access_token;}}catch{}
 if(!token)return NextResponse.json({error:"Sign in required."},{status:401});
 if(request.headers.get("x-mp-session-handle")!==createHash("sha256").update(token).digest("hex"))return NextResponse.json({error:"Session changed. Please retry."},{status:409});
 return forwardStaffRequest(request,resource,token);
}
export {staff as GET,staff as POST,staff as PATCH};
