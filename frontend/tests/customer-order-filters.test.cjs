const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),path=require("node:path"),Module=require("node:module");
const file=path.resolve(__dirname,"../src/lib/customer-order-filters.ts"),m=new Module(file,module);
m._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
const {customerOrderStatus,customerOrderDate,orderTimeOptions,filterCustomerOrders}=m.exports;
const base={id:"1",orderNumber:"MP-ONE",date:"28/12/2026",status:"Order Placed",stageIndex:0,paymentStatus:"Pending",items:[{name:"Studio Photo Album",category:"Albums",options:{Size:"A3","Photo Capacity":"80"},meta:"Custom album",monogram:"Class 2026"}]};
const pending=base, processing={...base,id:"2",orderNumber:"MP-TWO",status:"Production",stageIndex:3,paymentStatus:"Confirmed",createdAt:"2026-12-27T09:00:00Z"},
shipped={...base,id:"3",orderNumber:"MP-THREE",status:"Dispatch",stageIndex:6,paymentStatus:"Confirmed",date:"20/11/2026"},
delivered={...base,id:"4",orderNumber:"MP-FOUR",status:"Delivered",stageIndex:8,paymentStatus:"Confirmed",date:"10/04/2025"},
cancelled={...base,id:"5",orderNumber:"MP-FIVE",lifecycleStatus:"Cancelled",date:"10/04/2024"},
returned={...base,id:"6",orderNumber:"MP-SIX",lifecycleStatus:"Returned",date:"10/04/2023"},
failed={...base,id:"7",orderNumber:"MP-SEVEN",paymentStatus:"Failed",date:"10/04/2022"},
refunded={...base,id:"8",orderNumber:"MP-EIGHT",paymentStatus:"Refunded",date:"10/04/2021"};
const all=[pending,processing,shipped,delivered,cancelled,returned,failed,refunded];
assert.deepEqual(all.map(customerOrderStatus),["Pending","Processing","On the way","Delivered","Cancelled","Returned","Payment failed","Refunded"]);
assert.equal(customerOrderDate({date:"31/02/2026"}),null);
const now=new Date(2026,11,30,23,59);
assert.deepEqual(orderTimeOptions(now).map(x=>x.key),["last30","2026","2025","2024","older"]);
assert.deepEqual(filterCustomerOrders(all,"",[],["last30"],now).map(x=>x.id),["1","2"]);
assert.deepEqual(filterCustomerOrders(all,"",["Pending","Delivered"],[],now).map(x=>x.id),["1","4"]);
assert.deepEqual(filterCustomerOrders(all,"",["Delivered"],["2026"],now),[]);
assert.deepEqual(filterCustomerOrders(all,"mp-four album A3",[],[],now).map(x=>x.id),["4"]);
assert.deepEqual(filterCustomerOrders(all,"class 2026",["Processing"],["2026"],now).map(x=>x.id),["2"]);
assert.deepEqual(filterCustomerOrders(all,"",[],["older"],now).map(x=>x.id),["6","7","8"]);
assert.deepEqual(filterCustomerOrders(all,"unmatched",[],[],now),[]);
console.log("PASS: order status, date, multiple filters, search, and newest-first sorting; failed/refunded never falsely classified as cancellation.");
