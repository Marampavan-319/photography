import type { CustomerOrder } from "@/types/store";
import { backendLoadProductReviews, backendMyPurchaseReviews, backendSavePurchaseReview, backendDeletePurchaseReview } from "@/lib/backend-v2";
export { backendLoadProductReviews, backendMyPurchaseReviews, backendSavePurchaseReview, backendDeletePurchaseReview };
export type PublicReview = {id:string;product_id:string;variant:string;author:string;city?:string;rating:number;title:string;comment:string;verified:boolean;created_at:string;updated_at:string};
export type PurchaseReview = {id:string;rating:number;title:string;comment:string;created_at:string;updated_at:string;published:boolean};
export type ReviewablePurchase = {order_id:string;item_index:number;product_id:string;product_name:string;variant:string;order_date:string;combo_slug?:string;combo_option_id?:string;size?:string;upgrade?:boolean;review:PurchaseReview|null};
export function reviewProductHref(item:ReviewablePurchase) {
  if (item.combo_slug) return "/combos/"+encodeURIComponent(item.combo_slug)+"?option="+encodeURIComponent(item.combo_option_id||item.product_id)+(item.upgrade?"&upgrade=1":"");
  return "/products/"+encodeURIComponent(item.product_id)+(item.size?"?size="+encodeURIComponent(item.size):"");
}
export function reviewDate(date:string) { return new Date(date).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}); }


export function orderAllowsReview(order:CustomerOrder){
 return !order.lifecycleStatus?.startsWith("Cancel") && (order.paymentStatus==="Confirmed" || (order.lifecycleStatus==="Returned"&&order.paymentStatus==="Refunded"));
}
