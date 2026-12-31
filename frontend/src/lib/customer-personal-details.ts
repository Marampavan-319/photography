import type { CustomerGender } from "@/types/store";
export const CUSTOMER_GENDERS=["Male","Female","Other","Prefer not to say"] as const;
export function isCustomerGender(value:unknown):value is CustomerGender{
  return typeof value==="string"&&(CUSTOMER_GENDERS as readonly string[]).includes(value);
}
export function splitProfileName(name:string):{firstName:string;lastName:string}{
  const parts=name.trim().split(/\s+/).filter(Boolean);
  return {firstName:parts[0]??"",lastName:parts.slice(1).join(" ")};
}
export function customerPersonalDetails(value:unknown,name:string){
  const fallback=splitProfileName(name);
  const row=value&&typeof value==="object"?value as Record<string,unknown>:{};
  return {
    firstName:typeof row.first_name==="string"?row.first_name:fallback.firstName,
    lastName:typeof row.last_name==="string"?row.last_name:fallback.lastName,
    gender:isCustomerGender(row.gender)?row.gender:null,
  };
}
