const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
const backing=new Map();global.localStorage={getItem:k=>backing.get(k)||null,setItem:(k,v)=>backing.set(k,v),removeItem:k=>backing.delete(k)};global.window={dispatchEvent:()=>{}};
process.env.NEXT_PUBLIC_SUPABASE_URL='https://staging.invalid';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test-only';
let savedCart=[{qty:2,uploadedPhoto:{backendPath:"customer/photo.png"}}];let orders=[];const roles={customer:'customer',admin:'admin',manufacturer:'manufacturer',other:'customer'};let requestCount=0;let requests=[];let failData=false;let disabledProfile=false;
global.fetch=async(url,init={})=>{const p=new URL(url,"https://app.invalid").pathname;requests.push(p);const headers=init.headers||{};const token=(headers.Authorization||'').replace('Bearer ','');const role=roles[token];const body=JSON.parse(init.body||'{}');const response=(x,status=200)=>new Response(JSON.stringify(x),{status});
 if(p.endsWith('/token'))return response({access_token:body.email,refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:body.email,email:body.email}});
 if(p.endsWith('/user'))return response({id:token});
 if(failData&&/photo_(v2_orders|v2_inventory|v2_support|applications)$/.test(p))return response({message:'Unavailable'},503);
 if(p.endsWith('/photo_applications'))return response([]);
 if(p.endsWith('/photo_saved_cart')){if(init.method==='POST'){savedCart=body.lines;return response(null);}return response([{lines:savedCart}]);}
 if(p.includes('/object/sign/'))return response({signedURL:'/signed/test'});
 if(p.endsWith('/photo_v2_staff'))return response(role==='customer'?[]:[{role,active:true}]);
 if(['/photo_ambassadors','/photo_v2_inventory','/photo_v2_stock_history','/photo_v2_support'].some(endpoint=>p.endsWith(endpoint)))return response([]);
 if(p.endsWith('/photo_profiles'))return response([{id:token,name:token,email:token,phone:'1234567890',city:'Test',active:!disabledProfile}]);
 if(p.endsWith('/photo_v2_orders'))return response(role==='customer'?orders.filter(o=>o.customer_id===token):orders);
 if(p.endsWith('/photo_checkout_v2')){if(role!=='customer')return response({message:'Forbidden'},403);const old=orders.find(o=>o.request_id===body.p_request&&o.customer_id===token);if(old)return response(old.id);const id='00000000-0000-0000-0000-000000000001';orders.push({id,request_id:body.p_request,customer_id:token,customer_name:body.p_name,customer_email:token,customer_phone:body.p_phone,delivery_address:body.p_address,created_at:'2026-12-22',stage:0,stage_history:{},subtotal:100,gst:12,items:[],payment_status:'Pending'});requestCount++;return response(id);}
 if(p.endsWith('/photo_order_update_v2')){if(role==='customer')return response({message:'Forbidden'},403);orders[0].stage=body.p_target;return response(null);}
 if(p.endsWith('/api/admin/manufacturers'))return response({accounts:[]}); if(p.endsWith('/logout'))return response(null);
 return response({message:'Unknown mocked path'},404);
};
function loadPolicy(){const f=path.resolve(__dirname,"../src/lib/customer-page-data.ts");const m=new Module(f,module);m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f);return m.exports;}
function load(){const f=path.resolve(__dirname,'../src/lib/backend-v2.ts');const code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const m=new Module(f,module);m.filename=f;m.paths=module.paths;const req=m.require.bind(m);m.require=x=>x==='@/lib/customer-page-data'?loadPolicy():x==='@/data/catalogue'?{ORDER_STAGES:['Order Placed','Order Confirmed','Manufacturer Processing','Production','Quality Check','Packaging','Dispatch','Delivery','Delivered']}:req(x);m._compile(code,f);return m.exports;}
(async()=>{
 let b=load();
 const authPaths=['/auth/v1/token','/auth/v1/user','/rest/v1/photo_v2_staff','/rest/v1/photo_ambassadors','/rest/v1/photo_profiles'];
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
 await b.backendCheckout('request-1',params,[]);await b.backendCheckout('request-1',params,[]);
 assert.equal(requestCount,1);
 b=load();requests=[];
 await b.restoreBackend();
 assert.deepEqual(requests,authPaths.slice(1));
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
  assert.deepEqual(requests,['/rest/v1/photo_v2_inventory']);
  await b.refreshBackendInventory(true);
  assert.deepEqual(requests,['/rest/v1/photo_v2_inventory','/rest/v1/photo_v2_inventory']);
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
 await b.backendSignIn('admin','password','admin');
 assert.equal(b.backendOrders().length,1);
 assert.ok(b.backendOrders()[0].items[0].uploadedPhotos[0].photos[0].dataUrl);
 await b.backendUpdateOrder(orders[0].id,0,1);
 await b.backendSignIn('manufacturer','password','manufacturer');
 assert.equal(b.backendOrders()[0].stageIndex,1);
 await b.backendSignIn('customer','password','customer');
 await b.refreshBackendOrders();
 await assert.rejects(b.backendUpdateOrder(orders[0].id,1,2));
 assert.equal(b.backendOrders()[0].stageIndex,1);
 console.log('PASS: customer login and restore make only identity/role/profile requests; optional data failures do not reject sign-in; idempotency, owner isolation, disabled account and role rejection, staff workflow regression. Database enforcement NOT tested by this mock.');
})().catch(e=>{console.error(e);process.exitCode=1});
