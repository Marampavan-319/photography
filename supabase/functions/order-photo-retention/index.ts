// Authenticated, idempotent cleanup worker. The database chooses exact paths.
Deno.serve(async (req) => {
  const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
  if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
  const token=req.headers.get("x-retention-token")??"";
  if(token.length!==72)return reply(401,{error:"Unauthorized"});
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!service)return reply(503,{error:"Worker configuration unavailable"});
  const headers={"Content-Type":"application/json","apikey":service,"Authorization":"Bearer "+service};
  async function rpc(name:string,body:unknown){
    const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(body)});
    if(!r.ok)throw new Error("RPC "+r.status);
    return await r.json();
  }
  try{
    const paths=await rpc("photo_retention_claim_v2",{p_token:token}) as {path:string}[];
    let deleted=0,failed=0;
    for(const entry of paths){
      if(!/^[0-9a-f-]{36}\/[^/]+$/i.test(entry.path)||entry.path.includes("..")){failed++;continue;}
      try{
        const r=await fetch(url+"/storage/v1/object/photo-order-images",{method:"DELETE",headers,body:JSON.stringify({prefixes:[entry.path]})});
        // Always verify through the database: an already-removed object is an idempotent success.
        if(!r.ok&&r.status!==404){failed++;continue;}
        const ok=await rpc("photo_retention_finish_v2",{p_token:token,p_path:entry.path});
        if(ok)deleted++;else failed++;
      }catch{failed++;}
    }
    return reply(failed?503:200,{claimed:paths.length,deleted,failed});
  }catch(e){return reply(String(e).includes("403")||String(e).includes("401")?401:503,{error:"Retention worker unavailable or unauthorized"});}
});
