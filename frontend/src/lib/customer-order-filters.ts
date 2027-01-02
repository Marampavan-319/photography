import type { CustomerOrder } from "@/types/store";

export const ORDER_STATUS_FILTERS = ["Pending","Processing","On the way","Delivered","Cancelled","Returned","Payment failed","Refunded"] as const;
export type CustomerOrderStatus = typeof ORDER_STATUS_FILTERS[number];

export function customerOrderStatus(order:CustomerOrder):CustomerOrderStatus {
  // Only an explicitly recorded cancellation/return may appear as such.
  const explicit=String(order.lifecycleStatus??order.status).toLowerCase();
  if(explicit==="cancelled"||explicit==="canceled")return "Cancelled";
  if(explicit==="returned")return "Returned";
  if(order.paymentStatus==="Refunded")return "Refunded";
  if(order.paymentStatus==="Failed")return "Payment failed";
  if(order.stageIndex===8||order.status==="Delivered")return "Delivered";
  if(order.stageIndex===6||order.stageIndex===7)return "On the way";
  if(order.paymentStatus==="Pending"||(order.stageIndex===0&&order.paymentStatus!=="Confirmed"))return "Pending";
  return "Processing";
}

export function customerOrderDate(order:Pick<CustomerOrder,"date"|"createdAt">):Date|null {
  if(order.createdAt){const d=new Date(order.createdAt);if(Number.isFinite(d.getTime()))return d;}
  const parts=order.date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(parts){
    const day=Number(parts[1]),month=Number(parts[2])-1,year=Number(parts[3]),d=new Date(year,month,day);
    return d.getFullYear()===year&&d.getMonth()===month&&d.getDate()===day?d:null;
  }
  const d=new Date(order.date);
  return Number.isFinite(d.getTime())?d:null;
}
export function orderTimeOptions(now:Date):{key:string;label:string}[]{
  const year=now.getFullYear();
  return [{key:"last30",label:"Last 30 days"},...Array.from({length:3},(_,i)=>({key:String(year-i),label:String(year-i)})),{key:"older",label:"Older"}];
}
export function filterCustomerOrders(
  orders:readonly CustomerOrder[],query:string,statuses:readonly CustomerOrderStatus[],times:readonly string[],now=new Date()
):CustomerOrder[] {
  const tokens=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const cutoff=new Date(now.getFullYear(),now.getMonth(),now.getDate()-29).getTime();
  const year=now.getFullYear();
  return orders.filter(order=>{
    const status=customerOrderStatus(order);
    if(statuses.length&&!statuses.includes(status))return false;
    if(times.length){
      const date=customerOrderDate(order);
      if(!date)return false;
      if(!times.some(time=>time==="last30"?date.getTime()>=cutoff&&date.getTime()<=now.getTime():time==="older"?date.getFullYear()<year-2:date.getFullYear()===Number(time)))return false;
    }
    if(!tokens.length)return true;
    const searchable=[order.orderNumber,order.status,status,order.paymentStatus,...order.items.flatMap(item=>[item.name,item.category,item.meta,item.monogram,...Object.entries(item.options??{}).flat()])].filter(Boolean).join(" ").toLowerCase();
    return tokens.every(token=>searchable.includes(token));
  }).sort((a,b)=>(customerOrderDate(b)?.getTime()??0)-(customerOrderDate(a)?.getTime()??0));
}
