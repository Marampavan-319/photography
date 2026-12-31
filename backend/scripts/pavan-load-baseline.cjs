// Controlled, read-only API ramp against the local Pavan integration.
// Run only with --run. Creates disposable confirmed customers, never orders or payments.
const fs=require('node:fs'),crypto=require('node:crypto'),{performance}=require('node:perf_hooks');
if(!process.argv.includes('--run'))throw Error('Explicit --run required for live Pavan Testing baseline.');
const env=Object.fromEntries(fs.readFileSync('.env','utf8').split(/\r?\n/).filter(x=>/^\w+=/.test(x)).map(x=>{let i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1).trim().replace(/^["']|["']$/g,'')]}));
const url=env.SUPABASE_URL,secret=env.SUPABASE_SERVICE_ROLE_KEY,base='http://127.0.0.1:3000';
if(!url?.includes('tlojhceaanyuqezczjmu')||!secret)throw Error('Not the authorized Pavan Testing target.');
const adminHeaders={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
const fixtures=[];const tag=crypto.randomBytes(4).toString('hex');
const parse=r=>r.json().catch(()=>null);
const timeout=()=>AbortSignal.timeout(20000);
async function user(i){const email='load-'+tag+'-'+i+'@example.com',password='Test!'+crypto.randomBytes(12).toString('hex')+'Aa1';
 const r=await fetch(url+'/auth/v1/admin/users',{method:'POST',headers:adminHeaders,body:JSON.stringify({email,password,email_confirm:true,user_metadata:{name:'Pavan load fixture',phone:'9876543210'}}),signal:timeout()});
 const account=await parse(r);if(!r.ok||!account?.id)throw Error('Fixture creation '+r.status);
 const f={id:account.id,email};fixtures.push(f);
 const begin=performance.now();
 const login=await fetch(base+'/api/portal-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({portal:'customer',action:'login',identifier:email,password}),signal:timeout()});
 const body=await parse(login);if(!login.ok||body?.access_token||body?.refresh_token||!body?.session_handle)throw Error('Secure login '+login.status);
 f.cookie=login.headers.get('set-cookie')?.split(';')[0];f.handle=body.session_handle;if(!f.cookie)throw Error('Session cookie missing');
 f.loginMs=Math.round(performance.now()-begin);return f;
}
function percentile(sorted,n){return Math.round(sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*n)-1)]||0)}
function endpoint(path,auth){return base+'/api/portal-session/data?path='+encodeURIComponent(path)+'&portal=customer&auth='+(auth?'1':'0')}
async function workload(i){
 const f=fixtures[i%fixtures.length];const kind=i%4;let resource,method='GET',body;
 if(kind===0)resource='/rest/v1/photo_v2_inventory?select=sku,price,details';
 else if(kind===1)resource='/rest/v1/photo_catalogue_entities?select=id,kind,metadata&kind=in.(product,combo_collection)';
 else if(kind===2)resource='/rest/v1/photo_customer_state?select=wishlist,addresses&user_id=eq.'+f.id;
 else {resource='/rest/v1/rpc/photo_pricing_settings_v2';method='POST';body='{}'}
 const privateRead=kind===2,headers={'Content-Type':'application/json',...(privateRead?{Cookie:f.cookie,'X-MP-Session-Handle':f.handle}:{})};
 const t=performance.now();try{const r=await fetch(endpoint(resource,privateRead),{method,headers,body,signal:timeout()});const x=await parse(r);const valid=kind===0?Array.isArray(x)&&x.length===62:kind===1?Array.isArray(x)&&x.length===17:kind===2?Array.isArray(x):x?.gstRate===0.12&&x?.paymentMode==='test_only';return {ms:performance.now()-t,status:r.status,ok:r.ok&&valid}}catch{return {ms:performance.now()-t,status:0,ok:false}}
}
(async()=>{let failed=false;try{
  for(let i=0;i<5;i++)await user(i);
  console.log('5 disposable Customer login times ms:',fixtures.map(x=>x.loginMs).join(', '));
  for(const concurrency of [1,5,10,20]){
   const t=performance.now(),results=[];
   for(let round=0;round<3;round++){const batch=await Promise.all(Array.from({length:concurrency},(_,i)=>workload(i+round*concurrency)));results.push(...batch);}
   const duration=(performance.now()-t)/1000,ordered=results.map(r=>r.ms).sort((a,b)=>a-b),errors=results.filter(r=>!r.ok),p95=percentile(ordered,.95);
   const report={concurrency,requests:results.length,errors:errors.length,errorRate:errors.length/results.length,p50:percentile(ordered,.5),p95,p99:percentile(ordered,.99),max:Math.round(ordered.at(-1)),requestsPerSecond:Number((results.length/duration).toFixed(2)),statuses:Object.fromEntries([...new Set(results.map(r=>r.status))].map(status=>[status,results.filter(r=>r.status===status).length]))};
   console.log(JSON.stringify(report));if(errors.length||p95>4000){failed=true;console.log('Stopped ramp: error or p95 threshold exceeded.');break;}
  }
}catch(e){console.error('Load baseline aborted:',e.message);failed=true}finally{
 for(const f of fixtures){try{
   if(f.cookie)await fetch(base+'/api/portal-session',{method:'POST',headers:{'Content-Type':'application/json',Cookie:f.cookie},body:JSON.stringify({portal:'customer',action:'logout',remote:true}),signal:timeout()});
   const u=await fetch(url+'/auth/v1/admin/users/'+f.id,{headers:adminHeaders,signal:timeout()});const row=await parse(u);if(!u.ok||row?.email!==f.email)throw Error('Fixture identity could not be verified');
   const del=await fetch(url+'/auth/v1/admin/users/'+f.id,{method:'DELETE',headers:adminHeaders,signal:timeout()});if(!del.ok)throw Error('Fixture delete '+del.status);console.log('Fixture cleaned');
 }catch(e){failed=true;console.log('Cleanup needs attention:',f.id,e.message)}}
 if(failed)process.exitCode=1;
}})();
