import { backendBusinessNotifications,backendMarkNotificationsRead,backendProfile, currentBackendRole, backendAmbassadorCode, backendUpdateProfile, backendAmbassadorExtras, backendUpdateAmbassadorExtras } from "@/lib/backend-v2";
import {
  listPostNotificationsForAmbassador,
} from "@/lib/portal-data";
import type { AmbassadorReferredCustomer, AmbassadorReferredOrder } from "@/lib/ambassador-api";
import {isIndianMobile} from "@/lib/customer-contact-validation";

export type AmbassadorAccount = {
  id: string;
  name: string;
  email: string;
  username?: string;
  referralCode: string;
  college?: string;
  pincode?: string;
};

export type AmbassadorSession = {
  ambassadorId: string;
  email: string;
  name: string;
  referralCode: string;
  college?: string;
  signedInAt: string;
};

export type AmbassadorNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  kind?: "post" | "system";
  postId?: string;
  postType?: "gallery" | "text";
  excerpt?: string;
  college?: string;
  thumbnailUrl?: string;
  thumbnailPath?: string;
  postedAt?: string;
};

export type AmbassadorProfileRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  college?: string;
  pincode?: string;
  social: string;
  bio: string;
  referralCode: string;
};

export type AmbassadorWorkspace = {
  profile: AmbassadorProfileRecord;
  ambassadorId: string;
  customers: AmbassadorReferredCustomer[];
  orders: AmbassadorReferredOrder[];
  commissions: unknown[];
  notifications: AmbassadorNotification[];
};


export function getAmbassadorAccounts():AmbassadorAccount[]{const p=backendProfile();return p&&currentBackendRole()==="ambassador"?[{id:p.id,name:p.name,email:p.email,referralCode:backendAmbassadorCode(),college:backendAmbassadorExtras().college,pincode:backendAmbassadorExtras().pincode}]:[];}
export function createAmbassadorSession(account: AmbassadorAccount): AmbassadorSession {
  return {
    ambassadorId: account.id,
    email: account.email,
    name: account.name,
    referralCode: account.referralCode,
    college: account.college,
    signedInAt: new Date().toISOString(),
  };
}

export function getAmbassadorSession():AmbassadorSession|null{const p=getAmbassadorAccounts()[0];return p?createAmbassadorSession(p):null;}

export function getAmbassadorProfile(ambassadorId: string): AmbassadorProfileRecord | null {
  const account = getAmbassadorAccounts().find((item) => item.id === ambassadorId);
  if (!account) return null;
  const saved = backendAmbassadorExtras();
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    phone: backendProfile()?.phone || "",
    city: backendProfile()?.city || "",
    college: String(account.college || saved?.college || ""),
    pincode: String(account.pincode || saved?.pincode || ""),
    social: String(saved?.social || ""),
    bio: String(saved?.bio || ""),
    referralCode: account.referralCode,
  };
}

export async function updateAmbassadorAccountProfile(
  ambassadorId: string,
  updates: Pick<AmbassadorProfileRecord, "name" | "phone" | "city" | "social" | "bio">
): Promise<{ ok: boolean; error?: string }> {
  const current = getAmbassadorProfile(ambassadorId);
  if (!current) return { ok: false, error: "Ambassador account not found." };
  const name = updates.name.trim();
  if (name.length < 2) return { ok: false, error: "Enter a name with at least two characters." };
  if (updates.phone.trim() && !isIndianMobile(updates.phone)) {
    return { ok: false, error: "Enter a valid phone number." };
  }
  try { await backendUpdateProfile({name,phone:updates.phone,city:updates.city}); await backendUpdateAmbassadorExtras({social:updates.social,bio:updates.bio}); }
  catch(error) { return {ok:false,error:(error as Error).message}; }

  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

export function getAmbassadorWorkspace(ambassadorId:string,remote?:{customers:AmbassadorReferredCustomer[];orders:AmbassadorReferredOrder[]}):AmbassadorWorkspace{
 const profile=getAmbassadorProfile(ambassadorId);if(!profile)throw Error("Unknown Ambassador account");
 const posts=listPostNotificationsForAmbassador(ambassadorId);
 const notifications:AmbassadorNotification[]=backendBusinessNotifications().map(n=>{
  const p=posts.find(p=>p.id===n.id);
  return {id:n.id,title:n.title,message:n.message,createdAt:n.created_at,read:!!n.read_at,kind:p?"post":"system",...(p?{postId:p.postId,postType:p.postType,excerpt:p.excerpt,college:p.college,thumbnailUrl:p.thumbnailUrl,thumbnailPath:p.thumbnailPath,postedAt:p.postedAt}:{})};
 });
 return {ambassadorId,profile,customers:remote?.customers??[],orders:remote?.orders??[],commissions:[],notifications};
}
export function markAmbassadorNotificationRead(ambassadorId:string,notificationId?:string):AmbassadorWorkspace{
 if(backendProfile()?.id===ambassadorId)void backendMarkNotificationsRead(notificationId).catch(()=>{});
 return getAmbassadorWorkspace(ambassadorId);
}
