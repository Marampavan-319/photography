"use client";
import {useEffect,useState} from "react";
import {currentBackendRole,refreshBackendOrders,refreshBackendInventory,refreshBackendTickets} from "@/lib/backend-v2";
type Resource="orders"|"inventory"|"tickets"|"profile";
export function useManufacturerResource(resource:Resource){
 const [result,setResult]=useState<{resource:Resource;state:"loading"|"ready"|"error";error?:string}>({resource,state:"loading"});
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
   let alive=true,busy=false;
   const refresh=async()=>{
     if(!alive||busy||document.visibilityState==="hidden")return;
     busy=true;
     try{
       if(currentBackendRole()!=="manufacturer")throw Error("Manufacturer sign-in required.");
       if(resource==="orders")await refreshBackendOrders();
       if(resource==="inventory")await refreshBackendInventory();
       if(resource==="tickets")await refreshBackendTickets();
       if(alive)setResult({resource,state:"ready"});
     }catch(error){if(alive)setResult({resource,state:"error",error:error instanceof Error?error.message:"Unable to load data."});}
     finally{busy=false;}
   };
   void refresh();
   const timer=window.setInterval(refresh,resource==="inventory"?60000:30000);
   window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
   return()=>{alive=false;window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[resource,attempt]);
 return {state:result.resource===resource?result.state:"loading",error:result.error,retry:()=>{setResult({resource,state:"loading"});setAttempt(v=>v+1);}};
}
