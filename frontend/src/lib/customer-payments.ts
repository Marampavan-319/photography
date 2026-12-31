import type { CustomerOrder } from "@/types/store";

export const PAYMENT_STATUSES = ["Pending","Confirmed","Failed","Refunded"] as const;
export type PaymentStatus = typeof PAYMENT_STATUSES[number];
type OrderPayment = Pick<CustomerOrder,"paymentStatus"|"paymentStatusUpdatedAt"|"createdAt"|"paymentMethod"|"total">;
const timestamp=(value?:string)=>value&&/T\d{2}:\d{2}/.test(value)&&Number.isFinite(Date.parse(value))?value:undefined;

// Older pending orders may use their recorded placement time. Never present
// an order creation date as a later successful payment or refund timestamp.
export function paymentRecordedAt(order:OrderPayment):string|undefined {
  return timestamp(order.paymentStatusUpdatedAt)??(order.paymentStatus==="Pending"?timestamp(order.createdAt):undefined);
}
export function parsePaymentDateFilter(value:string,end=false):number|undefined {
  if(!value)return undefined;
  // datetime-local fields are explicitly shown in India time irrespective of browser timezone.
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return NaN;
  const time=Date.parse(value+(end?":59.999":":00")+"+05:30");
  return Number.isFinite(time)?time:NaN;
}
export function filterPaymentOrders(orders:readonly CustomerOrder[],owner:string,status:PaymentStatus|"all",from:string,to:string) {
  const start=parsePaymentDateFilter(from),end=parsePaymentDateFilter(to,true);
  if((start!==undefined&&!Number.isFinite(start))||(end!==undefined&&!Number.isFinite(end))||(start!==undefined&&end!==undefined&&start>end))return [];
  return orders.filter(order=>{
    if(order.customerId!==owner||!order.paymentStatus||(status!=="all"&&order.paymentStatus!==status))return false;
    const recorded=paymentRecordedAt(order),time=recorded?Date.parse(recorded):undefined;
    if((start!==undefined||end!==undefined)&&time===undefined)return false;
    return (start===undefined||time!>=start)&&(end===undefined||time!<=end);
  }).sort((a,b)=>(Date.parse(paymentRecordedAt(b)??"")||0)-(Date.parse(paymentRecordedAt(a)??"")||0));
}
export function paymentAmountSummary(order:OrderPayment):{amount:number|null;label:string} {
  if(order.paymentMethod.startsWith("Simulated:"))return {amount:0,label:"Actual charge (test mode)"};
  if(order.paymentStatus==="Pending"||order.paymentStatus==="Failed")return {amount:0,label:"Payment recorded"};
  if(order.paymentStatus==="Confirmed")return {amount:order.total,label:"Confirmed order amount"};
  return {amount:null,label:"Refund amount not verified"};
}
export function normalizeUpiId(value:string):string|null{
  const normalized=value.trim().toLowerCase();
  return /^[a-z0-9._-]{1,100}@[a-z0-9._-]{2,40}$/.test(normalized)?normalized:null;
}
export function normalizeSavedUpiIds(value:unknown):string[]{
  if(!Array.isArray(value))return [];
  const normalized:string[]=[];
  for(const item of value){
    const id=typeof item==="string"?normalizeUpiId(item):null;
    if(id&&!normalized.includes(id))normalized.push(id);
    if(normalized.length===10)break;
  }
  return normalized;
}
