import { customerOrderDate, type CustomerOrderStatus } from "@/lib/customer-order-filters";
import type { CustomerOrder, OrderItemSummary } from "@/types/store";

export function dayLabel(order:CustomerOrder) {
  const date=customerOrderDate(order);
  return date?date.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):order.date;
}
export function exactStageDate(value?:string){
  if(!value)return "";
  const date=customerOrderDate({date:value});
  return date?date.toLocaleDateString("en-IN",{day:"numeric",month:"short"}):"";
}
export function currentStatusText(order:CustomerOrder,status:CustomerOrderStatus){
  if(status==="Delivered"){
    const date=exactStageDate(order.stageHistory?.[8]);return date?"Delivered on "+date:"Delivered";
  }
  if(status==="Processing")return order.paymentStatus==="Confirmed"&&order.stageIndex<=1?"Order Confirmed":order.status||"Processing";
  if(status==="On the way")return order.status==="Delivery"?"Out for delivery":"On the way";
  if(status==="Pending")return "Pending";
  return status;
}
export function statusDescription(order:CustomerOrder,status:CustomerOrderStatus){
  switch(status){
    case "Delivered":return "Your order has been delivered.";
    case "Cancelled":return "This order is cancelled.";
    case "Returned":return "This order was returned.";
    case "Payment failed":return "Payment was not completed.";
    case "Refunded":return "The order payment was refunded.";
    case "Pending":return order.paymentStatus==="Pending"?"Payment confirmation is pending.":"Your order has been placed.";
    default:return order.paymentStatus==="Confirmed"&&order.stageIndex<=1?"Payment confirmed.":"Current stage: "+order.status;
  }
}
export function productHref(item:OrderItemSummary){
  if(item.isCombo&&item.comboSlug){
    const search=new URLSearchParams();
    if(item.comboOptionId)search.set("option",item.comboOptionId);
    if(item.options?.Upgrade)search.set("upgrade","1");
    return "/combos/"+encodeURIComponent(item.comboSlug)+(search.size?"?"+search.toString():"");
  }
  return "/products/"+encodeURIComponent(item.productId)+(item.options?.Size?"?size="+encodeURIComponent(item.options.Size):"");
}
