import { NextRequest, NextResponse } from "next/server";
// Existing API paths are retained, but privileged operations run exclusively in Express.
export async function forwardStaffRequest(request:NextRequest,resource:string,serverToken?:string){
 const origin=request.headers.get("origin");if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:"Origin not permitted."},{status:403});
 const token=serverToken?"Bearer "+serverToken:request.headers.get("authorization");if(!token)return NextResponse.json({error:"Sign in required."},{status:401});
 const endpoint=process.env.BACKEND_API_URL,key=process.env.PORTAL_GATEWAY_KEY;if(!endpoint||!key)return NextResponse.json({error:"Staff backend unavailable."},{status:503});
 try{const body=request.method==="GET"?undefined:await request.arrayBuffer();if(body&&body.byteLength>1024*1024)return NextResponse.json({error:"Request too large."},{status:413});
 const res=await fetch(endpoint.replace(/\/$/,"")+"/pavan-staff/"+encodeURIComponent(resource),{method:request.method,headers:{Authorization:token,"Content-Type":"application/json","X-MP-Gateway-Key":key},body,cache:"no-store",signal:AbortSignal.timeout(30000)});
 return new NextResponse(res.status===204?null:await res.arrayBuffer(),{status:res.status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Staff backend temporarily unavailable."},{status:503});}
}
