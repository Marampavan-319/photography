"use client";
export function ManufacturerLoadingState({state,error,retry}:{state:"loading"|"ready"|"error";error?:string;retry:()=>void}){
 return <div role={state==="error"?"alert":"status"} className="rounded-xl border border-[#E5E7EB] p-8 text-center text-sm text-[#6B7280]">{state==="error"?<><p>{error||"Unable to load Manufacturer data."}</p><button className="mt-3 underline" onClick={retry}>Retry</button></>:"Loading Manufacturer data..."}</div>;
}
