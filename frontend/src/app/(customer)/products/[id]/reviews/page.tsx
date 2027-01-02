"use client";
import {use} from "react";
import Link from "next/link";
import {getProductById} from "@/data/catalogue";
import {ProductReviews,useProductReviews} from "@/components/customer/ProductReviews";
export default function ProductReviewsPage({params}:{params:Promise<{id:string}>}){
  const {id}=use(params),product=getProductById(id),feed=useProductReviews(product?[id]:[]);
  return <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
    <Link href={product?"/products/"+id+"#product-reviews":"/products"} className="text-sm font-semibold text-primary underline">Back to {product?.name??"catalogue"}</Link>
    {product?<ProductReviews feed={feed} title={product.name}/>:<p>Product not found.</p>}
  </main>;
}
