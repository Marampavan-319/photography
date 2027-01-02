"use client";
import {useEffect} from "react";
import {useRouter} from "next/navigation";
export default function CustomerSupportRedirect(){
  const router=useRouter();
  useEffect(()=>{router.replace("/profile?tab="+(window.location.hash==="#reviews"?"reviews":"support"));},[router]);
  return <main className="p-8 text-sm" role="status">Opening My Profile...</main>;
}
