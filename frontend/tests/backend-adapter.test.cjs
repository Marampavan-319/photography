const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
const backing=new Map();global.localStorage={getItem:k=>backing.get(k)||null,setItem:(k,v)=>backing.set(k,v),removeItem:k=>backing.delete(k)};const listeners=new Map();global.CustomEvent=global.CustomEvent||class CustomEvent extends Event{constructor(type,options){super(type);this.detail=options?.detail;}};global.window={dispatchEvent:()=>{},addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
process.env.NEXT_PUBLIC_SUPABASE_URL='https://staging.invalid';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test-only';
const cookieJar=new Map();let sessionSerial=0;let savedCart=[{qty:2,uploadedPhoto:{backendPath:"customer/photo.png"}}];let orders=[];const roles={customer:'customer',admin:'admin',manufacturer:'manufacturer',ambassador:'ambassador',other:'customer'};let requestCount=0;let requests=[];let signupBody=null;let mockPayouts=[];let failData=false;let disabledProfile=false;let refreshMode="ok",refreshCount=0,loginOffline=false,roleOffline=false;
const verification=(id,portal)=>({role:portal,profile:{id,email:id,name:id,phone:"1234567890",city:"Test",active:true},ambassador:portal==="ambassador"?{referral_code:"REF"}:null});
global.fetch=async(url,init={})=>{const route=new URL(url,"https://app.invalid");if(route.pathname==="/api/portal-session/data"){const portal=route.searchParams.get("portal"),auth=route.searchParams.get("auth")==="1",session=cookieJar.get(portal);url="https://staging.invalid"+route.searchParams.get("path");init={...init,headers:{...init.headers,...(auth&&session?{Authorization:"Bearer "+session.access_token}:{})}};}if(route.pathname==="/api/portal-session/staff"){const map={ambassadors:"/api/staff/ambassadors",customers:"/api/staff/customers",manufacturers:"/api/admin/manufacturers","account-status":"/api/staff/accounts/status"};url=map[route.searchParams.get("resource")];const session=cookieJar.get("admin");init={...init,headers:{...init.headers,...(session?{Authorization:"Bearer "+session.access_token}:{})}};}const p=new URL(url,"https://app.invalid").pathname;requests.push(p);const headers=init.headers||{};const token=(headers.Authorization||'').replace('Bearer ','');const role=roles[token];const body=JSON.parse(init.body||'{}');const response=(x,status=200)=>new Response(JSON.stringify(x),{status});
 if(p==='/api/portal-session'){
  const portal=body.portal,action=body.action;
  if(action==='logout'){cookieJar.delete(portal);return response({ok:true});}
  if((action==='login'||action==='register')&&loginOffline)return response({error:'Authentication temporarily unavailable'},503);
  if(action==='restore'){
   if(roleOffline)return response({error:'Role verification temporarily unavailable'},503);
   let current=cookieJar.get(portal);if(!current)return response({error:'No session'},401);
   if(current.expires_at<=Date.now()/1000+60){
    refreshCount++;
    if(refreshMode==='invalid')return response({error:'Invalid refresh token'},401);
    if(refreshMode==='offline')return response({error:'Unavailable'},503);
    const id=refreshMode==='wrong'?'other':current.user.id;
    current={access_token:id,expires_at:Math.floor(Date.now()/1000)+3600,client_session_id:current.client_session_id,user:{id,email:id}};
    cookieJar.set(portal,current);
   }
   if(disabledProfile||roles[current.user.id]!==portal)return response({error:'Account disabled.'},403);
   return response({session_handle:current.access_token,expires_at:current.expires_at,client_session_id:current.client_session_id,user:current.user,verification:verification(current.user.id,portal)});
  }
  if(disabledProfile)return response({error:'Account disabled.'},403);
  if(roles[body.identifier]!==portal)return response({error:'This account does not have '+portal+' access.'},403);
  if(action==='register'){signupBody={data:{...(body.referralCode?{referral_code:body.referralCode}:{})}};if(body.referralCode&&body.referralCode!=='REF')return response({error:'Invalid or inactive referral code'},400);}
  const id=body.identifier,current={access_token:id,expires_at:Math.floor(Date.now()/1000)+3600,client_session_id:'cookie-'+(++sessionSerial),user:{id,email:id}};
  cookieJar.set(portal,current);return response({session_handle:current.access_token,expires_at:current.expires_at,client_session_id:current.client_session_id,user:current.user,verification:verification(current.user.id,portal)});
 }
 if(p.endsWith('/token')&&new URL(url).searchParams.get('grant_type')==='refresh_token'){
  refreshCount++;
  if(refreshMode==='invalid')return response({message:'Invalid refresh token'},400);
  if(refreshMode==='offline')return response({message:'Unavailable'},503);
  const id=refreshMode==='wrong'?'other':'customer';
  return response({access_token:id,refresh_token:'rotated-'+refreshCount,expires_at:Math.floor(Date.now()/1000)+3600,user:{id,email:id}});
 }
 if(p.endsWith('/photo_verify_portal_v3')){
  if(roleOffline)return response({message:'Role verification temporarily unavailable'},503);
  if(disabledProfile)return response({message:'Account disabled.'},403);
  if(role!==body.p_portal)return response({message:'This account does not have '+body.p_portal+' access.'},403);
  return response({role,profile:{id:token,email:token,name:token,phone:'1234567890',city:'Test',active:true},ambassador:role==='ambassador'?{referral_code:'REF'}:null});
 }
 if(p.endsWith('/photo_ambassador_data_v2')){
  if(role!=='ambassador')return response({message:'Forbidden'},403);
  const resources={summary:{referralCode:'REF',referredCustomersCount:1,referredOrdersCount:1,totalReferralRevenue:100},customers:[{id:'referred',name:'Test Referred',email:'test@example.invalid',city:'Test',registeredAt:'2026-12-24',orderCount:1,totalSpent:100}],orders:[{id:'test-order',orderNumber:'MP-TEST',customerName:'Test Referred',status:'Delivered',totalAmount:100,commissionAmount:2,commissionStatus:'earned',createdAt:'2026-12-24',paymentStatus:'Confirmed',customerId:'referred'}],commissions:{pending:0,earned:2,paid:0,reversed:0,requested:0,commissionRate:.02,availableBalance:mockPayouts.length?0:2,balanceDeficit:0},payouts:mockPayouts};
  return response(resources[body.p_resource]);
 }
 if(p.endsWith('/photo_ambassador_request_payout_v2')){
  if(role!=='ambassador')return response({message:'Forbidden'},403);
  if(body.p_amount!==2||!body.p_request)return response({message:'Insufficient available commission'},400);
  const previous=mockPayouts.find(p=>p.id===body.p_request);if(previous)return response(previous);if(mockPayouts.length)return response({message:'Insufficient available commission'},400);const payout={id:body.p_request,amount:2,status:'requested',requestedAt:'2026-12-24',processedAt:null,reference:null};mockPayouts.push(payout);return response(payout);
 }
 if(p.endsWith('/signup')){signupBody=body;if(body.data.referral_code&&body.data.referral_code!=='REF')return response({message:'Invalid or inactive referral code'},400);return response({access_token:body.email,refresh_token:'signup',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:body.email,email:body.email}});}
 if(p.endsWith('/token'))return response({access_token:body.email,refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:body.email,email:body.email}});
 if(p.endsWith('/user'))return response({id:token});
 if(failData&&/photo_(v2_orders|v2_inventory|v2_support|applications)$/.test(p))return response({message:'Unavailable'},503);
 if(p.endsWith('/photo_applications'))return response([]);
 if(p.endsWith('/photo_catalogue_entities'))return response([]);
 if(p.endsWith('/photo_v2_colleges'))return response([{name:'Database Campus'}]);
 if(p.endsWith('/photo_v2_audit_events'))return response([{id:'audit-1',actor_id:'11111111-1111-4111-8111-111111111111',actor_role:'customer',action:'order_created',record_id:'order-1',details:'Recorded by database',created_at:'2026-12-28'}]);
 if(p.endsWith('/photo_v2_notifications'))return response([]);
 if(p.endsWith('/photo_profiles')&&new URL(url).searchParams.get('select')==='id,name')return response([{id:'11111111-1111-4111-8111-111111111111',name:'Test Actor'}]);
 if(p.endsWith('/photo_admin_dashboard_stats_v2'))return response({orders:2,confirmedRevenue:0,stockUnits:618});
 if(p.endsWith('/photo_pricing_settings_v2'))return response({gstRate:0,paymentMode:"test_only"});
 if(p.endsWith('/photo_quote_v2'))return response({subtotal:100,gst:0,total:100,gstRate:0});
 if(p.endsWith('/photo_saved_cart')){if(init.method==='POST'){savedCart=body.lines;return response(null);}return response([{lines:savedCart}]);}
 if(p.includes('/object/sign/'))return response({signedURL:'/signed/test'});
 if(p.endsWith('/photo_v2_staff'))return response(role==='customer'||role==='ambassador'?[]:[{role,active:true}]);
 if(p.endsWith('/photo_ambassadors'))return response(role==='ambassador'?[{active:true,referral_code:'REF'}]:[]);
 if(['/photo_ambassadors','/photo_v2_inventory','/photo_v2_stock_history','/photo_v2_support'].some(endpoint=>p.endsWith(endpoint)))return response([]);
 if(p.endsWith('/photo_profiles'))return response([{id:token,name:token,email:token,phone:'1234567890',city:'Test',active:!disabledProfile}]);
 if(p.endsWith('/photo_v2_orders'))return response(role==='customer'?orders.filter(o=>o.customer_id===token):orders);
 if(p.endsWith('/photo_checkout_preview_v2')){if(role!=='customer')return response({message:'Forbidden'},403);const old=orders.find(o=>o.request_id===body.p_request&&o.customer_id===token);if(old)return response(old.id);const id='00000000-0000-0000-0000-000000000001';orders.push({id,request_id:body.p_request,customer_id:token,customer_name:body.p_name,customer_email:token,customer_phone:body.p_phone,delivery_address:body.p_address,created_at:'2026-12-22',stage:0,stage_history:{},subtotal:100,gst:0,items:[],payment_status:'Pending'});requestCount++;return response(id);}
 if(p.endsWith('/photo_order_update_v2')){if(role==='customer')return response({message:'Forbidden'},403);orders[0].stage=body.p_target;return response(null);}
 if(p.endsWith('/api/admin/manufacturers'))return response({accounts:[]}); if(p.endsWith('/logout'))return response(null);
 return response({message:'Unknown mocked path'},404);
};
function loadPolicy(name="customer-page-data"){const f=path.resolve(__dirname,"../src/lib/"+name+".ts");const m=new Module(f,module);m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;}
function load(){const f=path.resolve(__dirname,'../src/lib/backend-v2.ts');const code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const m=new Module(f,module);m.filename=f;m.paths=module.paths;const req=m.require.bind(m);m.require=x=>x==='@/lib/private-media'?loadPolicy('private-media'):x==='@/lib/customer-page-data'?loadPolicy():x==='@/lib/order-stage-progress'?loadPolicy('order-stage-progress'):x==='@/lib/customer-payments'?loadPolicy('customer-payments'):x==='@/lib/customer-personal-details'?loadPolicy('customer-personal-details'):x==='@/lib/college-catalogue'?{replaceCollegeNames:()=>{}}:x==='@/lib/catalogue-pricing'?{applyInventoryPricing:()=>{},applyCatalogueMetadata:()=>{}}:x==='@/data/catalogue'?{ORDER_STAGES:['Order Placed','Order Confirmed','Manufacturer Processing','Production','Quality Check','Packaging','Dispatch','Delivery','Delivered']}:req(x);m._compile(code,f);return m.exports;}
(async()=>{
 let b=load();
 const authPaths=['/api/portal-session'];
 failData=true;requests=[];
 await b.backendSignIn('customer','password','customer');
 assert.deepEqual(requests,authPaths);
 requests=[];
 assert.equal(await b.backendLoadCartCount(),2);
 assert.deepEqual(requests,['/rest/v1/photo_saved_cart']);
 requests=[];
 await b.backendLoadCart();
 assert.deepEqual(requests,['/storage/v1/object/sign/photo-order-images/customer/photo.png']);
 requests=[];await b.backendSaveCart([]);assert.equal(await b.backendLoadCartCount(),0);assert.deepEqual(requests,['/rest/v1/photo_saved_cart','/rest/v1/photo_saved_cart']);
 requests=[];
 const photo={backendPath:'customer/photo.png',dataUrl:'https://staging.invalid/signed/test',fileName:'photo.png',fileSize:0,mimeType:'image/png'};
 await Promise.all([b.backendSaveCart([{cartItemId:'a',qty:1,uploadedPhoto:photo}]),b.backendSaveCart([{cartItemId:'a',qty:3,uploadedPhoto:photo}])]);
 assert.equal(await b.backendLoadCartCount(),3);
 assert.equal(savedCart[0].uploadedPhoto.backendPath,'customer/photo.png');
 assert.equal(savedCart[0].uploadedPhoto.dataUrl,'');
 assert.ok(!requests.some(p=>p.includes('/storage/')));
 await assert.rejects(b.backendSaveCart([{qty:1,uploadedPhoto:{...photo,backendPath:'other/photo.png'}}]),/Invalid cart photo owner/);
 assert.equal(await b.backendLoadCartCount(),3);


 assert.equal(b.currentBackendRole(),'customer');
 await Promise.allSettled([b.refreshBackendOrders(),b.refreshBackendInventory(),b.refreshBackendTickets(),b.refreshBackendApplications(),b.refreshCustomerAvatar()]);
 assert.equal(b.currentBackendRole(),'customer');
 assert.equal(b.backendProfile().email,'customer');
 failData=false;
 const params={customerName:'Customer Test',customerPhone:'1234567890',deliveryAddress:'Test address'};
 assert.deepEqual(await b.backendQuote([{sku:"demo",qty:1}]),{subtotal:100,gst:0,total:100,gstRate:0});
 await b.backendCheckout('request-1',params,[]);await b.backendCheckout('request-1',params,[]);
 assert.equal(orders[0].gst,0);
 assert.equal(requestCount,1);
 b=load();requests=[];
 await b.restoreBackend();
 assert.deepEqual(requests,authPaths);
 assert.equal(b.backendOrders().length,0);
 await b.refreshBackendOrders();
 assert.equal(b.backendOrders().length,1);
 requests=[];
 await Promise.all([b.refreshBackendOrders(),b.refreshBackendOrders()]);
 assert.deepEqual(requests,[]);
 const clock=Date.now;
 let now=clock();Date.now=()=>now;
 try{
  now+=61000;requests=[];
  await Promise.all([b.refreshBackendOrders(),b.refreshBackendOrders()]);
  assert.deepEqual(requests,['/rest/v1/photo_v2_orders']);
  requests=[];
  await b.refreshBackendInventory();
  await b.refreshBackendInventory();
  assert.deepEqual(requests,['/rest/v1/photo_v2_inventory','/rest/v1/photo_catalogue_entities']);
  await b.refreshBackendInventory(true);
  assert.deepEqual(requests,['/rest/v1/photo_v2_inventory','/rest/v1/photo_catalogue_entities','/rest/v1/photo_v2_inventory','/rest/v1/photo_catalogue_entities']);
   requests=[];await b.refreshBackendColleges();await b.refreshBackendColleges();assert.deepEqual(requests,['/rest/v1/photo_v2_colleges']);
 }finally{Date.now=clock;}
 // Two customer orders with distinct private photo paths.
 orders[0].items=[{productId:'p1',photos:['customer/order-one.jpg']}];
 orders.push({...orders[0],id:'order-two',items:[{productId:'p2',photos:['customer/order-two.jpg']}]});
 requests=[];
 await b.refreshBackendOrders(true);
 assert.deepEqual(requests,['/rest/v1/photo_v2_orders']);
 assert.equal(b.backendOrders()[0].items[0].uploadedPhotos[0].photos[0].dataUrl,'');
 requests=[];
 const selected=await b.loadCustomerOrderPhotos(orders[0].id);
 assert.deepEqual(requests,['/storage/v1/object/sign/photo-order-images/customer/order-one.jpg']);
 assert.ok(selected[0].uploadedPhotos[0].photos[0].dataUrl);
 requests=[];
 await b.loadCustomerOrderPhotos(orders[0].id);
 assert.deepEqual(requests,[]);
 await b.loadCustomerOrderPhotos('order-two');
 assert.deepEqual(requests,['/storage/v1/object/sign/photo-order-images/customer/order-two.jpg']);
 await assert.rejects(b.loadCustomerOrderPhotos('not-my-order'));
 await b.backendSignIn('other','password','customer');
 await b.refreshBackendOrders();
 assert.equal(b.backendOrders().length,0);
 await assert.rejects(b.loadCustomerOrderPhotos(orders[0].id));
 orders.pop();
 await assert.rejects(b.backendSignIn('customer','password','admin'));
 assert.equal(b.currentBackendRole(),null);
 disabledProfile=true;
 await assert.rejects(b.backendSignIn('customer','password','customer'),/Account disabled/);
 assert.equal(b.currentBackendRole(),null);disabledProfile=false;
 requests=[];await b.backendSignIn('admin','password','admin');assert.deepEqual(requests,authPaths);
 requests=[];
 await Promise.all([b.refreshBackendAdminDashboardStats(),b.refreshBackendAdminRecentAudit()]);
 assert.ok(requests.includes('/rest/v1/rpc/photo_admin_dashboard_stats_v2'));
 assert.ok(requests.includes('/rest/v1/photo_v2_audit_events'));
 assert.ok(requests.includes('/rest/v1/photo_profiles'));
 assert.equal(requests.length,3);
 assert.equal(b.backendAdminRecentAudit()[0].actor_name,'Test Actor');
 assert.equal(b.backendBusinessAudit().length,0);

 await b.hydratePartnerPortal();
 assert.equal(b.backendOrders().length,1);
 assert.ok(b.backendOrders()[0].items[0].uploadedPhotos[0].photos[0].dataUrl);
 await b.backendUpdateOrder(orders[0].id,0,1);
 requests=[];await b.backendSignIn('manufacturer','password','manufacturer');assert.deepEqual(requests,authPaths);
 await b.hydratePartnerPortal();
 assert.equal(b.backendOrders()[0].stageIndex,1);
 await b.backendSignIn('customer','password','customer');
 await b.refreshBackendOrders();
 await assert.rejects(b.backendUpdateOrder(orders[0].id,1,2));
 assert.equal(b.backendOrders()[0].stageIndex,1);
 const sessionKey='mp_portal_session_signal_v4_customer';
 const originalClock=Date.now;let sessionClock=originalClock();Date.now=()=>sessionClock;
 const expire=()=>{sessionClock+=3601000;};
 expire();refreshCount=0;
 await Promise.all([b.refreshBackendOrders(true),b.verifyBackendAccountStatus()]);
 assert.equal(refreshCount,1);assert.equal(b.currentBackendRole(),'customer');
 expire();refreshMode='offline';
 await assert.rejects(b.verifyBackendAccountStatus(),/Unavailable/);
 assert.ok(cookieJar.has('customer'));
 refreshMode='invalid';
 await assert.rejects(b.verifyBackendAccountStatus(),/Invalid refresh token/);
 assert.equal(b.currentBackendRole(),null);assert.equal(cookieJar.has('customer'),false);assert.equal(b.backendOrders().length,0);
 refreshMode='ok';await b.backendSignIn('customer','password','customer');
 expire();refreshMode='wrong';
 await assert.rejects(b.verifyBackendAccountStatus(),/Session changed/);
 assert.equal(b.currentBackendRole(),null);assert.equal(cookieJar.has('customer'),false);
 refreshMode='ok';await b.backendSignIn('customer','password','customer');
 roles.customer='admin';await assert.rejects(b.verifyBackendAccountStatus());
 assert.equal(b.currentBackendRole(),null);assert.equal(cookieJar.has('customer'),false);roles.customer='customer';
 await b.backendSignIn('customer','password','customer');
 disabledProfile=true;await assert.rejects(b.verifyBackendAccountStatus());
 assert.equal(b.currentBackendRole(),null);disabledProfile=false;
 await b.backendSignIn('customer','password','customer');
 const unsub=b.installBackendSessionSync();
 const replacement={...cookieJar.get('customer'),client_session_id:'new-login-same-user'};cookieJar.set('customer',replacement);backing.set(sessionKey,'login-signal');
 listeners.get('storage')({key:sessionKey,newValue:'login-signal'});
 assert.equal(b.currentBackendRole(),null);assert.equal(b.backendProfile(),null);assert.equal(b.backendOrders().length,0);
 unsub();await b.restoreBackend();assert.equal(b.currentBackendRole(),'customer');
 disabledProfile=true;await assert.rejects(b.backendRegister('customer','password','Name','123'),/Account disabled/);
 assert.equal(cookieJar.has('customer'),true);assert.equal(b.currentBackendRole(),'customer');await assert.rejects(b.verifyBackendAccountStatus());assert.equal(cookieJar.has('customer'),false);assert.equal(b.currentBackendRole(),null);disabledProfile=false;
 // Four portal tabs retain independent storage, authentication and caches.
 const customer=load(),admin=load(),manufacturer=load(),ambassador=load();
 await customer.backendSignIn('customer','password','customer');
 await admin.backendSignIn('admin','password','admin');
 await manufacturer.backendSignIn('manufacturer','password','manufacturer');
 await ambassador.backendSignIn('ambassador','password','ambassador');
 for(const role of ['customer','admin','manufacturer','ambassador']){assert.ok(cookieJar.has(role));assert.equal(backing.has('mp_backend_'+role+'_session_v3'),false);assert.match(backing.get('mp_portal_session_signal_v4_'+role),/^login-/);}
 assert.equal(customer.currentBackendRole(),'customer');
 assert.equal(admin.currentBackendRole(),'admin');
 assert.equal(manufacturer.currentBackendRole(),'manufacturer');
 assert.equal(ambassador.currentBackendRole(),'ambassador');
 requests=[];
 await ambassador.refreshAmbassadorPage('/ambassador/dashboard','dashboard');
 assert.ok(requests.includes('/rest/v1/photo_v2_notifications'));
 assert.ok(!requests.some(p=>p.includes('photo_v2_posts')||p.includes('photo_v2_post_recipients')));
 assert.deepEqual(ambassador.backendAdminRecentAudit(),[]);

 // A temporary failure must neither preemptively log out nor emit logout for any portal.
 loginOffline=true;requests=[];
 for(const [adapter,id,portal] of [[customer,'customer','customer'],[admin,'admin','admin'],[manufacturer,'manufacturer','manufacturer'],[ambassador,'ambassador','ambassador']]){
  const before=cookieJar.get(portal);
  await assert.rejects(adapter.backendSignIn(id,'password',portal),/temporarily unavailable/);
  assert.equal(cookieJar.get(portal),before);assert.equal(adapter.currentBackendRole(),portal);
  assert.match(backing.get('mp_portal_session_signal_v4_'+portal),/^login-/);
 }
 assert.deepEqual(requests,Array(4).fill('/api/portal-session'));loginOffline=false;
 roleOffline=true;
 await assert.rejects(customer.verifyBackendAccountStatus(),/temporarily unavailable/);
 assert.ok(cookieJar.has('customer'));assert.equal(customer.currentBackendRole(),'customer');roleOffline=false;
 const stop=customer.installBackendSessionSync();
 listeners.get('storage')({key:'mp_portal_session_signal_v4_admin',newValue:'logout-test'});
 listeners.get('storage')({key:null});
 assert.equal(customer.currentBackendRole(),'customer');
 await admin.backendSignOut();
 listeners.get('storage')({key:'mp_portal_session_signal_v4_admin',newValue:'logout-test'});
 listeners.get('storage')({key:null});
 assert.equal(customer.currentBackendRole(),'customer');
 assert.ok(cookieJar.has('customer'));
 assert.ok(cookieJar.has('manufacturer'));
 assert.ok(cookieJar.has('ambassador'));
 assert.equal(cookieJar.has('admin'),false);
 stop();
 const navigation=load();navigation.selectBackendPortal('customer');await navigation.restoreBackend();
 assert.equal(navigation.currentBackendRole(),'customer');
 navigation.selectBackendPortal('manufacturer');assert.equal(navigation.backendProfile(),null);await navigation.restoreBackend();
 assert.equal(navigation.currentBackendRole(),'manufacturer');
 navigation.selectBackendPortal('customer');await navigation.restoreBackend();
 assert.equal(navigation.currentBackendRole(),'customer');
 assert.equal(navigation.backendProfile().id,'customer');
 await assert.rejects(navigation.backendSignIn('customer','password','admin'),/does not have admin access/);
 assert.ok(cookieJar.has('customer'));
 assert.equal(customer.currentBackendRole(),'customer');
 // Actual Ambassador RPC contracts: role gate, deduplicated reads, payout RPC and rejection.
 requests=[];
 await assert.rejects(customer.backendAmbassadorData('summary'),/Ambassador sign-in required/);
 assert.deepEqual(requests,[]);
 const [a1,a2]=await Promise.all([ambassador.backendAmbassadorData('summary'),ambassador.backendAmbassadorData('summary')]);
 assert.equal(a1.referredCustomersCount,1);assert.deepEqual(a1,a2);
 assert.deepEqual(requests,['/rest/v1/rpc/photo_ambassador_data_v2']);
 assert.equal((await ambassador.backendAmbassadorData('customers'))[0].orderCount,1);
 assert.equal((await ambassador.backendAmbassadorData('orders'))[0].commissionAmount,2);
 assert.equal((await ambassador.backendAmbassadorData('commissions')).availableBalance,2);
 assert.deepEqual(await ambassador.backendAmbassadorData('payouts'),[]);
 await assert.rejects(ambassador.backendAmbassadorRequestPayout('mock-id',3),/Insufficient/);
 assert.equal((await ambassador.backendAmbassadorRequestPayout('mock-id',2)).status,'requested');
 await assert.rejects(customer.backendAmbassadorRequestPayout('mock-id',2),/Ambassador sign-in required/);
 assert.equal((await ambassador.backendAmbassadorRequestPayout('mock-id',2)).id,'mock-id');
 assert.equal((await ambassador.backendAmbassadorData('payouts')).length,1);
 assert.equal((await ambassador.backendAmbassadorData('commissions')).availableBalance,0);
 await assert.rejects(ambassador.backendAmbassadorRequestPayout('other-id',2),/Insufficient/);
 await ambassador.backendSignOut();
 assert.equal(await ambassador.restoreBackend(),null);
 assert.equal(ambassador.backendProfile(),null);
 await assert.rejects(ambassador.backendAmbassadorData('summary'),/Ambassador sign-in required/);
 const referralRegistration=load();
 await referralRegistration.backendRegister('customer','password','Referral Test','9876543210',' REF ');
 assert.equal(signupBody.data.referral_code,'REF');
 await assert.rejects(referralRegistration.backendRegister('customer','password','Referral Test','9876543210','INVALID'),/Invalid or inactive referral code/);
 assert.equal(referralRegistration.currentBackendRole(),'customer');
 await referralRegistration.backendRegister('customer','password','Referral Test','9876543210');
 assert.equal(Object.hasOwn(signupBody.data,'referral_code'),false);
 console.log('PASS: referral signup metadata, invalid referral rejection, optional referral, positive payout replay and balance update, Ambassador signed-out API protection (mock only)');
 console.log('PASS: Ambassador-owned summary, customers, orders, commissions and payout RPC contracts (mock only)');
 Date.now=originalClock;
 // A slow customer authentication request must fail with a retryable message, never leave a spinner forever.
 const beforeTimeout=AbortSignal.timeout, originalFetch=global.fetch;
 try{
  AbortSignal.timeout=()=>AbortSignal.abort(new DOMException("Timed out","TimeoutError"));
  global.fetch=async(url,init={})=>{if(init.signal?.aborted)throw init.signal.reason;return originalFetch(url,init);};
  const stalled=load();
  await assert.rejects(stalled.backendSignIn('customer','password','customer'),/Request timed out/);
  assert.equal(stalled.currentBackendRole(),null);
 }finally{AbortSignal.timeout=beforeTimeout;global.fetch=originalFetch;}
 console.log('PASS: customer auth timeout returns a retryable error without granting a session');
 console.log('PASS: independent four-portal sessions, isolated logout and storage events, navigation cache reset, wrong-role rejection');
 console.log('PASS: expiry, concurrent refresh, network failure, invalid refresh, identity mismatch, role change, disabled account, same-user tab session replacement, registration cleanup');
 console.log('PASS: customer login and restore make only identity/role/profile requests; optional data failures do not reject sign-in; idempotency, owner isolation, disabled account and role rejection, staff workflow regression. Database enforcement NOT tested by this mock.');
})().catch(e=>{console.error(e);process.exitCode=1});
