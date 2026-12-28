"use client";
import NextImage from "next/image";

import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { backendManufacturerDirectoryInfo, refreshBackendManufacturers, backendCustomerDirectoryError, refreshBackendCustomers, backendAmbassadorDirectory, refreshBackendAmbassadorDirectory, backendAmbassadorDirectoryError } from "@/lib/backend-v2";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ElementType } from "react";
import { AdminCataloguePage } from "@/components/admin/AdminCataloguePage";
import { AdminStockPage } from "@/components/admin/AdminStockPage";
import { AdminPaymentsPage } from "@/components/admin/AdminPaymentsPage";
import {
  CreateAmbassadorAccountModal,
  RejectApplicationModal,
  type PendingApplicationTarget,
} from "@/components/admin/AmbassadorApprovalModals";
import {
  Search, Filter, Eye, X, UserPlus, UserRound,
  ShoppingBag, Users, Store, History, ChevronDown, MoreHorizontal, MoreVertical
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  createAdminAmbassadorAccount,
  createManufacturerAccount,
  DEFAULT_COLLEGES,
  listAdminPosts,
  listAvailableColleges,
  readManufacturerAccounts,
  setManufacturerAccountStatus,
  countOrderUploadedPhotos,
  listManufacturerCustomers,
  listManufacturerOrders,
  listPortalActivity,
  MANUFACTURER_ORDER_STAGES,
  readApplications,
  readApprovedAmbassadors,
  setAmbassadorAccountStatus,
  setCustomerAccountStatus,
  updateManufacturerOrderStage,
  updateAmbassadorPassword,
  type AdminPost,
} from "@/lib/portal-data";

type ModuleKey = "products" | "stock" | "orders" | "customers" | "ambassadors" | "manufacturers" | "payments" | "histories";
type AdminContentModuleKey = Exclude<ModuleKey, "products" | "stock" | "payments">;
type Row = Record<string, string>;
const config: Record<AdminContentModuleKey, { title:string; eyebrow:string; description:string; icon:ElementType }> = {
  orders:{title:"Orders Management",eyebrow:"Fulfilment",description:"Monitor the complete order lifecycle, identify delays and review order history.",icon:ShoppingBag},
  customers:{title:"Customer Management",eyebrow:"Accounts",description:"View customer profiles and order summaries; activate or deactivate access without deleting linked records.",icon:Users},
  ambassadors:{title:"Ambassador Management",eyebrow:"Partners",description:"Review customer-submitted applications, approve or reject applicants, manage ambassador access and inspect referral and commission performance.",icon:UserRound},
  manufacturers:{title:"Manufacturer Management",eyebrow:"Production partners",description:"Review applications, manage manufacturer access and inspect production activity.",icon:Store},
  histories:{title:"History Management",eyebrow:"Audit trail",description:"Browse separate history sections for customers, ambassadors, manufacturers, orders, payments, Admin actions and published posts.",icon:History},
};

function Pill({value}:{value:string}) {
  const positive = ["Active","Approved","Available","Completed","Paid","Dispatched","Delivered","Existing college","Confirmed"].includes(value);
  const info = ["Gallery","Text","New college"].includes(value);
  const warning = ["Pending","Pending application","Low stock","In production","Order Placed","Order Confirmed","Manufacturer Processing","Production","Packaging","Dispatch","Delivery","Quality Check","Delayed"].includes(value);
  const danger = ["Inactive","Failed","Out of stock","Cancelled","Rejected","Refunded"].includes(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${positive?"border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]":info?"border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4F46E5]":warning?"border-[#FF5C35]/25 bg-[#FFF4F0] text-[#FF5C35]":danger?"border-red-200 bg-red-50 text-red-600":"border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"}`}>{value}</span>;
}
function Stat({label,value,description}:{label:string;value:string;description?:string}) { return <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">{label}</p><p className="mt-2 text-2xl font-semibold text-[#111827]">{value}</p>{description && <p className="mt-1 text-xs leading-5 text-[#6B7280]">{description}</p>}</div>; }

const ORDER_STAGES = MANUFACTURER_ORDER_STAGES;
const stageIndexFor = (status: string) => ORDER_STAGES.indexOf(status as (typeof ORDER_STAGES)[number]);

function OrderStageActions({ row, open, onToggle, onClose, onChange }: { row: Row; open: boolean; onToggle: () => void; onClose: () => void; onChange: (stage: string, mode: "advance" | "revert", reason?: string) => void }) {
  const [mode,setMode] = useState<"advance"|"revert"|null>(null);
  const [target,setTarget] = useState("");
  const [reason,setReason] = useState("");
  useEffect(() => { if (!open) { const timer=window.setTimeout(()=>{setMode(null);setTarget("");setReason("");},0);return()=>window.clearTimeout(timer); } }, [open]);
  const currentIndex = stageIndexFor(row.status);
  const available = mode === "advance"
    ? currentIndex >= 0 ? ORDER_STAGES.slice(currentIndex + 1, currentIndex + 2) : []
    : mode === "revert" && row.status !== "Delivered"
      ? ORDER_STAGES.slice(Math.max(0,currentIndex - 1), Math.max(0,currentIndex))
      : [];
  const close = () => { onClose(); setMode(null); setTarget(""); setReason(""); };
  return <div className="relative" data-order-action-menu>
    <button type="button" aria-label={`Order actions for ${row.id}`} onClick={onToggle} className="grid h-8 w-8 place-items-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"><MoreHorizontal size={17}/></button>
    {open && <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-xl">
      {!mode ? <>
        <button type="button" onClick={()=>setMode("advance")} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">Advance stage <span className="ml-auto text-[#6B7280]">›</span></button>
        <button type="button" onClick={()=>setMode("revert")} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">Revert stage <span className="ml-auto text-[#6B7280]">›</span></button>
      </> : <>
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-2 pb-2 pt-1"><span className="text-xs font-semibold text-[#111827]">{mode==="advance"?"Select next stage":"Select completed stage"}</span><button type="button" onClick={()=>setMode(null)} className="text-[11px] font-semibold text-[#FF5C35] hover:underline">Back</button></div>
        <div className="max-h-56 overflow-y-auto py-1">
          {available.length ? available.map(stage=><button type="button" key={stage} onClick={()=>{if(mode==="advance"){onChange(stage,"advance");close();}else{setTarget(stage);setMode(null);}}} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-[#111827] hover:bg-[#FFF4F0]">{stage}</button>) : <p className="px-3 py-3 text-xs leading-5 text-[#6B7280]">{mode==="advance"?"This order is already at the final stage.":"There are no completed stages before the current stage."}</p>}
        </div>
      </>}
    </div>}
    {target && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#111827]/40 p-4" onClick={close}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-2xl" onClick={e=>e.stopPropagation()}>
        <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wider text-[#6B7280]">Revert order stage</p><h3 className="mt-1 text-lg font-semibold text-[#111827]">{row.id}</h3></div><button type="button" onClick={close} className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={17}/></button></div>
        <div className="mt-4 rounded-xl bg-[#F8F9FA] p-3 text-xs"><p className="text-[#6B7280]">Revert to completed stage</p><p className="mt-1 font-semibold text-[#111827]">{target}</p></div>
        <label className="mt-4 block text-xs font-medium text-[#111827]">Reason for reverting <span className="text-[#FF5C35]">*</span><textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} placeholder="Explain why this order needs to move back..." className="mt-2 w-full resize-none rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]"/></label>
        <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button><button type="button" disabled={reason.trim().length<3} onClick={()=>{onChange(target,"revert",reason.trim());close();}} className="rounded-lg bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] disabled:cursor-not-allowed disabled:opacity-40">Confirm revert</button></div>
      </div>
    </div>}
  </div>;
}

export function AdminModulePage({ module }: { module: ModuleKey }) {
  if (module === "products") return <AdminCataloguePage />;
  if (module === "stock") return <AdminStockPage />;
  if (module === "payments") return <AdminPaymentsPage />;
  return <AdminModuleContent module={module} />;
}

function AdminModuleContent({ module }: { module: AdminContentModuleKey }) {
  const router = useRouter();
  const meta = config[module];
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("All");
  const [orderRows,setOrderRows] = useState<Row[]>([]);
  const [customerRows,setCustomerRows] = useState<Row[]>([]);
  const [histories,setHistories] = useState<Record<string, Row[]>>({
    Customers: [], Ambassadors: [], Manufacturers: [], Orders: [], Payments: [], Admin: [], Posts: [],
  });
  const [adminPosts,setAdminPosts] = useState<AdminPost[]>([]);
  const [selectedPost,setSelectedPost] = useState<AdminPost|null>(null);
  const [ambassadorRows,setAmbassadorRows] = useState<Row[]>([]);
  const [manufacturerRows,setManufacturerRows] = useState<Row[]>([]);
  const [historyTab,setHistoryTab] = useState("Customers");
  const [selected,setSelected] = useState<Row|null>(null);
  const [notice,setNotice] = useState("");
  const [showAddAmbassador,setShowAddAmbassador] = useState(false);
  const [newAmbassador,setNewAmbassador] = useState({ name: "", email: "", phone: "", college: DEFAULT_COLLEGES[0] ?? "", password: "" });
  const [showAmbassadorPassword,setShowAmbassadorPassword] = useState(false);
  const [createdCredentials,setCreatedCredentials] = useState<{ name: string; email: string; referralCode: string } | null>(null);
  const [acceptModalApp,setAcceptModalApp] = useState<PendingApplicationTarget | null>(null);
  const [rejectModalApp,setRejectModalApp] = useState<PendingApplicationTarget | null>(null);
  const [showAddManufacturer,setShowAddManufacturer] = useState(false);
  const [newManufacturer,setNewManufacturer] = useState({ name: "", email: "", phone: "", password: "" });
  const [showManufacturerPassword,setShowManufacturerPassword] = useState(false);
  const [manufacturerCredentials,setManufacturerCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const credentialEpoch=useRef(0);
  function closeManufacturerModal(){credentialEpoch.current++;setShowAddManufacturer(false);setManufacturerCredentials(null);setNewManufacturer({name:"",email:"",phone:"",password:""});setShowManufacturerPassword(false);}
  useEffect(()=>{if(!manufacturerCredentials?.password)return;const timer=window.setTimeout(()=>setManufacturerCredentials(current=>current?{...current,password:""}:null),120000);return()=>window.clearTimeout(timer);},[manufacturerCredentials?.password]);
  const [openOrderMenuId,setOpenOrderMenuId] = useState<string|null>(null);
  const [openAmbassadorMenuId,setOpenAmbassadorMenuId] = useState<string|null>(null);
  const [openManufacturerMenuId,setOpenManufacturerMenuId] = useState<string|null>(null);

  function refreshRecords() {
    const allOrders = listManufacturerOrders();
    const manufacturerAccounts = readManufacturerAccounts();
    const customers = listManufacturerCustomers().map((customer) => {
      const customerOrders = allOrders.filter((order) => order.customerId === customer.id);
      return {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone || "",
        city: customer.city || "",
        joined: customer.registeredAt ? new Date(customer.registeredAt).toLocaleDateString("en-IN") : "—",
        orders: String(customerOrders.length),
        spent: formatINR(customer.totalSpend),
        status: customer.status || "Active",
        deliveryAddress: "Saved addresses are private to the customer account.",
        paymentHistory: `${customerOrders.filter((order) => order.paymentStatus === "Confirmed").length} confirmed · ${customerOrders.filter((order) => !order.paymentStatus || order.paymentStatus === "Pending").length} pending`,
        cancelledOrders: String(customerOrders.filter((order) => (order.status as string) === "Cancelled").length),
        refunds: String(customerOrders.filter((order) => order.paymentStatus === "Refunded").length),
      };
    });
    setCustomerRows(customers);

    const customerIdsByEmail = new Map(customers.map((customer) => [customer.email.toLowerCase(), customer.id]));
    const orders = allOrders.map((order) => {
      const linked = order as typeof order & { manufacturerId?: string; manufacturerName?: string };
      const assignedManufacturer = manufacturerAccounts.find((account) => account.id === linked.manufacturerId || account.name.toLowerCase() === (linked.manufacturerName || "").toLowerCase());
      return {
      id: order.id,
      orderNumber: order.orderNumber,
      productName: order.items.map((item) => item.name).join(", "),
      productImage: order.items[0]?.img || "",
      customer: order.customerName,
      customerId: customerIdsByEmail.get(order.customerEmail.toLowerCase()) || "—",
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone || "",
      item: order.items.map((item) => `${item.name} × ${item.qty}`).join(", "),
      uploadedPhotos: String(countOrderUploadedPhotos(order)),
      orderDate: order.date,
      subtotal: formatINR(order.subtotal),
      tax: formatINR(order.gst),
      amount: formatINR(order.total),
      paymentMethod: order.paymentMethod,
      payment: order.paymentStatus || "Pending",
      manufacturer: linked.manufacturerName || assignedManufacturer?.name || "Not assigned",
      status: order.status,
      expected: order.estimatedDispatch,
      deliveryAddress: order.deliveryAddress,
      };
    });
    setOrderRows(orders);

    const accounts = readApprovedAmbassadors();
    const applications = readApplications();
    const profiles = backendAmbassadorDirectory();
    const accountRows: Row[] = accounts.map((account) => {
      const profile = profiles.find((item) => item.id === account.id || String(item.email || "").toLowerCase() === account.email.toLowerCase());
      const collegeName = String(account.college || profile?.college || "Not assigned");
      const isDefaultCollege = DEFAULT_COLLEGES.some((col) => col.toLowerCase() === collegeName.trim().toLowerCase());
      return {
        id: account.id,
        name: account.name,
        email: account.email,
        username: account.username || account.email.split("@")[0],
        phone: String(profile?.phone || ""),
        college: collegeName,
        collegeType: collegeName === "Not assigned" ? "Not assigned" : isDefaultCollege ? "Existing college" : "New college",
        pincode: String(account.pincode || profile?.pincode || "—"),
        social: String(profile?.social || ""),
        about: String(profile?.bio || ""),
        referralCode: account.referralCode,
        status: account.active === false ? "Inactive" : "Active",
        recordType: "account",
      };
    });
    const applicationRows: Row[] = applications
      .map((application) => {
        const collegeName = application.college?.trim() || "Not assigned";
        const isExisting = DEFAULT_COLLEGES.some((col) => col.toLowerCase() === collegeName.toLowerCase());
        return {
          id: application.id,
          name: application.name,
          email: application.email,
          username: "—",
          phone: application.phone,
          college: collegeName,
          collegeType: collegeName === "Not assigned" ? "Not assigned" : application.isCustomCollege || !isExisting ? "New college" : "Existing college",
          pincode: application.pincode || "—",
          social: application.social,
          about: application.about,
          referralCode: application.referralCode || "—",
          submittedAt: application.submittedAt,
          reviewNotes: application.reviewNotes || "",
          status:
            application.status === "Pending"
              ? "Pending application"
              : application.status === "Approved"
                ? "Approved"
                : "Rejected",
          recordType: "application",
        };
      });
    setAmbassadorRows([...accountRows, ...applicationRows]);

    setManufacturerRows(manufacturerAccounts.map(account => {
      const assignedOrders = allOrders.filter((order) => {
        const linked = order as typeof order & { manufacturerId?: string; manufacturerName?: string };
        return linked.manufacturerId === account.id || (linked.manufacturerName || "").trim().toLowerCase() === account.name.trim().toLowerCase();
      });
      return {
        id: account.id, name: account.name, email: account.email, phone: account.phone || "",
        joined: new Date(account.createdAt).toLocaleDateString("en-IN"),
        activeOrders: String(assignedOrders.filter(order => order.status !== "Delivered").length),
        completed: String(assignedOrders.filter(order => order.status === "Delivered").length),
        status: account.active ? "Active" : "Inactive", recordType: "account",
      };
    }));


    const activity = listPortalActivity();
    const toRow = (entry: (typeof activity)[number]): Row => ({
      id: entry.id,
      actor: entry.actor,
      portal: entry.portal,
      action: entry.action,
      recordId: entry.recordId,
      details: entry.details,
      createdAt: new Date(entry.createdAt).toLocaleString("en-IN"),
    });
    const activityRows = activity.map(toRow);
    const postsList = listAdminPosts();
    setAdminPosts(postsList);
    const postHistoryRows: Row[] = postsList.map((post) => {
      const resolvedType = (post.postType ?? (post.images.length > 0 ? "gallery" : "text")) === "gallery" ? "Gallery" : "Text";
      const summaryText = post.caption?.trim()
        ? (post.caption.trim().length > 65 ? `${post.caption.trim().slice(0, 65)}...` : post.caption.trim())
        : `${post.images.length} gallery image${post.images.length === 1 ? "" : "s"}`;
      return {
        id: post.id,
        postTitle: post.title,
        postType: resolvedType,
        collegeName: post.college,
        publishedDate: new Date(post.publishedAt || post.createdAt).toLocaleString("en-IN"),
        notifiedAmbassadors: `${post.ambassadorIds.length} ambassador${post.ambassadorIds.length === 1 ? "" : "s"}`,
        postDetails: summaryText,
      };
    });
    setHistories({
      Customers: activityRows.filter((row) => /customer/i.test(row.action)),
      Ambassadors: activityRows.filter((row) => /ambassador/i.test(row.action)),
      Manufacturers: activityRows.filter((row) => /manufacturer|stock|support ticket/i.test(row.action)),
      Orders: activityRows.filter((row) => /order/i.test(row.action)),
      Payments: activityRows.filter((row) => /payment|payout|commission/i.test(row.action)),
      Admin: activityRows.filter((row) => row.portal === "Admin"),
      Posts: postHistoryRows,
    });
  }

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    const tabTimer =
      requestedTab && ["Customers","Ambassadors","Manufacturers","Orders","Payments","Admin","Posts"].includes(requestedTab)
        ? window.setTimeout(() => setHistoryTab(requestedTab), 0)
        : undefined;
    const refresh = () => {refreshRecords();const error=module==='ambassadors'?backendAmbassadorDirectoryError():module==='manufacturers'?backendManufacturerDirectoryInfo().error:module==='customers'?backendCustomerDirectoryError():'';if(error)setNotice(error);};
    refresh();
    if(module==="customers")void refreshBackendCustomers();if(module==="ambassadors")void refreshBackendAmbassadorDirectory();if(module==="manufacturers"||module==="orders")void refreshBackendManufacturers().catch(()=>{});
    const directoryTimer=window.setInterval(()=>{if(document.visibilityState!=="hidden"){if(module==="customers")void refreshBackendCustomers();if(module==="ambassadors")void refreshBackendAmbassadorDirectory();if(module==="manufacturers"||module==="orders")void refreshBackendManufacturers().catch(()=>{});}},120000);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      if (tabTimer !== undefined) window.clearTimeout(tabTimer);
      window.clearInterval(directoryTimer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [module]);
  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest("[data-order-action-menu]")) setOpenOrderMenuId(null);
      if (!(event.target as HTMLElement | null)?.closest("[data-ambassador-action-menu]")) setOpenAmbassadorMenuId(null);
      if (!(event.target as HTMLElement | null)?.closest("[data-manufacturer-action-menu]")) setOpenManufacturerMenuId(null);
    };
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpenOrderMenuId(null); setOpenAmbassadorMenuId(null); setOpenManufacturerMenuId(null); } };
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const rows = module==="orders" ? orderRows : module==="customers" ? customerRows : module==="ambassadors" ? ambassadorRows : module==="manufacturers" ? manufacturerRows : histories[historyTab];
  const filtered = useMemo(()=>rows.filter(row=>{
    const searchable = module === "orders"
      ? [row.productName, row.orderNumber, row.customer, row.customerId, row.payment, row.status]
      : Object.values(row);
    return searchable.join(" ").toLowerCase().includes(query.toLowerCase()) && (filter==="All" || searchable.includes(filter));
  }),[rows,query,filter,module]);
  const columns = module === "orders"
    ? ["productName", "orderNumber", "customer", "customerId", "payment", "status"]
    : module === "ambassadors"
      ? ["id", "username", "email", "college", "pincode", "status"]
      : module === "customers"
      ? ["id", "name", "email", "phone", "orders", "spent", "status"]
      : module === "manufacturers"
        ? ["id", "name", "email", "phone", "status"]
        : rows.length ? Object.keys(rows[0]).filter((key)=>key!=="recordType" && !(module==="histories" && historyTab==="Posts" && key==="id")) : [];

  const updateStatus = async (row: Row, status: "Active" | "Inactive") => {
    if (status === "Inactive" && !window.confirm(`Deactivate access for ${row.name || row.email || "this account"}? Linked orders and history will be retained.`)) return;
    if (module === "customers") {
      const result = await setCustomerAccountStatus(row.email, status === "Active");
      if (!result.ok) setNotice(result.error || "Customer status could not be updated.");
      else setNotice(`Customer account ${status.toLowerCase()}. Existing orders and history were retained.`);
    } else if (module === "ambassadors" && row.recordType === "account") {
      const result=await setAmbassadorAccountStatus(row.id,status==="Active");
      setNotice(result.ok? `Ambassador access ${status.toLowerCase()}. Referral and commission history retained.`:result.error||"Ambassador access could not be updated.");
    } else if (module === "manufacturers" && row.recordType === "account") {
      const result = await setManufacturerAccountStatus(row.id, status === "Active");
      setNotice(result.ok ? `Manufacturer portal access ${status.toLowerCase()}. Related records were retained.` : result.error || "Manufacturer access could not be updated.");
    }
    refreshRecords();
  };

  const actionButton = (row:Row) => {
    if(module==="orders") return <OrderStageActions row={row} open={openOrderMenuId===row.id} onToggle={()=>setOpenOrderMenuId(current=>current===row.id?null:row.id)} onClose={()=>setOpenOrderMenuId(null)} onChange={async(stage,mode,reason)=>{
      const result=await updateManufacturerOrderStage(row.id,stage as (typeof MANUFACTURER_ORDER_STAGES)[number],reason);
      if(!result.ok) setNotice(result.error || "Order stage could not be updated.");
      else setNotice(`Order ${row.orderNumber} updated to ${stage}.`);
      refreshRecords();
    }}/>;
    if(module==="ambassadors") {
      const isPending = row.recordType === "application" && row.status === "Pending application";
      const isAccount = row.recordType === "account";
      return <div className="relative" data-ambassador-action-menu>
        <button type="button" aria-label={"More actions for Ambassador record " + row.id} aria-expanded={openAmbassadorMenuId===row.id}
          onClick={()=>setOpenAmbassadorMenuId(current=>current===row.id?null:row.id)}
          className="grid h-9 w-9 place-items-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8F9FA]">
          <MoreVertical size={18}/>
        </button>
        {openAmbassadorMenuId===row.id && <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl">
          <button type="button" onClick={()=>{setOpenAmbassadorMenuId(null);router.push("/admin/dashboard/ambassadors/"+row.id);}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">View profile</button>
          {isPending && <>
            <button type="button" onClick={()=>{setOpenAmbassadorMenuId(null);setAcceptModalApp({id:row.id,name:row.name,email:row.email,phone:row.phone,college:row.college,pincode:row.pincode});}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#FF5C35] hover:bg-[#FFF4F0]">Accept &amp; set credentials</button>
            <button type="button" onClick={()=>{setOpenAmbassadorMenuId(null);setRejectModalApp({id:row.id,name:row.name,email:row.email,phone:row.phone,college:row.college,pincode:row.pincode});}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">Reject application</button>
          </>}
          {isAccount && <>
            <button type="button" onClick={()=>{setOpenAmbassadorMenuId(null);const nextPassword=window.prompt("Enter a new password for this Ambassador (10+ characters, uppercase, lowercase, number and symbol):");if(nextPassword===null)return;const result=updateAmbassadorPassword(row.id,nextPassword);setNotice(result.ok?"Ambassador password reset. Share the new password with the account holder through your approved channel.":result.error||"Password could not be reset.");refreshRecords();}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">Reset credentials</button>
            <button type="button" onClick={()=>{setOpenAmbassadorMenuId(null);updateStatus(row,row.status==="Active"?"Inactive":"Active");}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">{row.status==="Active"?"Remove access":"Restore access"}</button>
          </>}
        </div>}
      </div>;
    }
    if(module==="customers") return <button onClick={()=>updateStatus(row,row.status==="Active"?"Inactive":"Active")} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#111827] hover:bg-[#F8F9FA]">{row.status==="Active"?"Deactivate":"Reactivate"}</button>;
    if(module==="manufacturers" && row.recordType==="account") return <div className="relative" data-manufacturer-action-menu><button type="button" aria-label={"More actions for Manufacturer record "+row.id} aria-expanded={openManufacturerMenuId===row.id} onClick={()=>setOpenManufacturerMenuId(current=>current===row.id?null:row.id)} className="grid h-9 w-9 place-items-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8F9FA]"><MoreVertical size={18}/></button>{openManufacturerMenuId===row.id && <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl"><button type="button" onClick={()=>{setOpenManufacturerMenuId(null);router.push("/admin/dashboard/manufacturers/"+row.id);}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">View profile</button><button type="button" onClick={()=>{setOpenManufacturerMenuId(null);setNotice("Password reset requires secure server-side account management. No password was changed.");}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">Reset credentials</button><button type="button" onClick={()=>{setOpenManufacturerMenuId(null);updateStatus(row,row.status==="Active"?"Inactive":"Active");}} className="block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#111827] hover:bg-[#FFF4F0]">{row.status==="Active"?"Remove access":"Restore access"}</button></div>}</div>;
    return <button onClick={()=>setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#111827] hover:bg-[#F8F9FA]"><Eye size={13}/> View</button>;
  };

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex items-start gap-3"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFF4F0] text-[#FF5C35]"><meta.icon size={20}/></span><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#6B7280]">{meta.eyebrow}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{meta.title}</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#6B7280]">{meta.description}</p></div></div>
      <span className="w-fit rounded-full bg-[#E6F7EE] px-3 py-1.5 text-xs font-semibold text-[#1E9E63]">{module==="manufacturers" ? "Live manufacturer accounts" : "Live customer records"}</span>
    </div>
    {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] p-3 text-xs leading-5 text-[#1E9E63]"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

    {module==="orders" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total orders" value={orderRows.length.toLocaleString("en-IN")}/><Stat label="Pending" value={orderRows.filter((row)=>/pending|placed|confirmed/i.test(row.status||"")).length.toLocaleString("en-IN")}/><Stat label="In production" value={orderRows.filter((row)=>/production/i.test(row.status||"")).length.toLocaleString("en-IN")}/><Stat label="Need attention" value={orderRows.filter((row)=>(row.payment||"")==="Failed"||(row.status||"")==="Quality Check").length.toLocaleString("en-IN")} description="Failed payments or orders awaiting quality check."/></div>}
    {module==="customers" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total customers" value={customerRows.length.toLocaleString("en-IN")} description="All customer accounts registered in this application."/><Stat label="Active accounts" value={customerRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")} description="Customers who can currently sign in and place orders."/><Stat label="Deactivated accounts" value={customerRows.filter((row)=>row.status==="Inactive").length.toLocaleString("en-IN")} description="Customers whose access has been temporarily switched off."/><Stat label="Customers with orders" value={customerRows.filter((row)=>Number(row.orders)>0).length.toLocaleString("en-IN")} description="Registered customers who have placed at least one order."/></div><div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><h2 className="text-sm font-semibold text-[#111827]">Important: deactivating a customer</h2><p className="mt-1 text-sm leading-6 text-[#6B7280]">Deactivating an account only stops that customer from accessing their account. It does not erase their profile, orders, uploaded photos, support conversations or payment records. This keeps existing orders and records available for customer service and tracking. You can reactivate the account later.</p></div></>}
    {module==="ambassadors" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total ambassadors" value={ambassadorRows.filter((row)=>row.recordType==="account").length.toLocaleString("en-IN")}/><Stat label="Active" value={ambassadorRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")}/><Stat label="Pending applications" value={ambassadorRows.filter((row)=>row.status==="Pending application").length.toLocaleString("en-IN")}/><Stat label="Rejected applications" value={ambassadorRows.filter((row)=>row.status==="Rejected").length.toLocaleString("en-IN")}/></div>}
    {module==="manufacturers" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total manufacturers" value={manufacturerRows.length.toLocaleString("en-IN")}/><Stat label="Active" value={manufacturerRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")}/><Stat label="Pending applications" value={manufacturerRows.filter((row)=>row.status==="Pending application").length.toLocaleString("en-IN")}/><Stat label="Inactive" value={manufacturerRows.filter((row)=>row.status==="Inactive").length.toLocaleString("en-IN")}/></div>}
    {module==="histories" && <div className="admin-card p-4"><div className="mb-3 flex items-center gap-2"><History size={17} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Choose a history section</h2></div><div className="flex flex-wrap gap-2">{Object.keys(histories).map(tab=><button key={tab} onClick={()=>{setHistoryTab(tab);setFilter("All");setQuery("");}} className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${historyTab===tab?"border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]":"border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:bg-[#F8F9FA]"}`}>{tab} History</button>)}</div><p className="mt-3 text-xs text-[#6B7280]">Each category has its own history. Records are read-only and retain the actor, portal, timestamp, related ID and change details.</p></div>}

    {module==="ambassadors" && <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={()=>{setCreatedCredentials(null);setNewAmbassador({name:"",email:"",phone:"",college:DEFAULT_COLLEGES[0]??"",password:""});setShowAddAmbassador(true);}} className="inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26]"><UserPlus size={14}/> Add ambassador</button><p className="text-xs text-[#6B7280]">Use Remove on an account row to disable access while preserving its referral and payment history.</p></div>}
    {module==="manufacturers" && <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={()=>{setManufacturerCredentials(null);setNewManufacturer({name:"",email:"",phone:"",password:""});setShowManufacturerPassword(false);setShowAddManufacturer(true);}} className="inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26]"><UserPlus size={14}/> Add manufacturer</button><p className="text-xs text-[#6B7280]">Remove access to disable sign-in without deleting linked records.</p></div>}

{showAddManufacturer && module==="manufacturers" && <div className="fixed inset-0 z-[100] grid place-items-center bg-[#111827]/40 p-4" onClick={closeManufacturerModal}><div role="dialog" aria-modal="true" aria-labelledby="add-manufacturer-title" className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-2xl" onClick={event=>event.stopPropagation()}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Production partners</p><h2 id="add-manufacturer-title" className="mt-1 text-xl font-semibold text-[#111827]">Add a Manufacturer</h2><p className="mt-1 text-sm text-[#6B7280]">Create a portal account for an authorized production partner.</p></div><button type="button" onClick={closeManufacturerModal} aria-label="Close" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={17}/></button></div>{manufacturerCredentials ? <div className="mt-5 space-y-3"><div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#111827]">Manufacturer account created</p><p className="mt-2 text-xs text-[#6B7280]">Share these credentials securely. The temporary password is shown only here.</p><div className="mt-3 grid gap-2 text-sm"><p><span className="text-[#6B7280]">Business:</span> <strong>{manufacturerCredentials.name}</strong></p><p><span className="text-[#6B7280]">Email:</span> <strong>{manufacturerCredentials.email}</strong></p><p><span className="text-[#6B7280]">Temporary password:</span> <strong className="select-all">{manufacturerCredentials.password||"Expired; use secure account recovery"}</strong></p></div></div><button type="button" onClick={closeManufacturerModal} className="w-full rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Done</button></div> : <form autoComplete="off" className="mt-5 space-y-4" onSubmit={async event=>{event.preventDefault();const epoch=credentialEpoch.current;const result=await createManufacturerAccount(newManufacturer);if(epoch!==credentialEpoch.current)return;setNewManufacturer(current=>({...current,password:""}));setShowManufacturerPassword(false);if(!result.ok){setNotice(result.error||"Manufacturer account could not be created.");return;}setManufacturerCredentials({name:result.account!.name,email:result.account!.email,password:result.temporaryPassword!});setNotice("Manufacturer account created. It can now sign in to the Manufacturer Portal.");refreshRecords();}}><label className="block"><span className="text-xs font-semibold text-[#111827]">Business / manufacturer name *</span><input required minLength={2} value={newManufacturer.name} onChange={event=>setNewManufacturer(current=>({...current,name:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="Manufacturer or studio name"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Work email *</span><input required type="email" name="manufacturer-work-email" autoComplete="off" value={newManufacturer.email} onChange={event=>setNewManufacturer(current=>({...current,email:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="name@company.com"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Phone number</span><input type="tel" value={newManufacturer.phone} onChange={event=>setNewManufacturer(current=>({...current,phone:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="Optional"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Initial password *</span><div className="mt-1.5 flex gap-2"><input required minLength={10} maxLength={64} name="manufacturer-initial-password" autoComplete="new-password" type={showManufacturerPassword?"text":"password"} value={newManufacturer.password} onChange={event=>setNewManufacturer(current=>({...current,password:event.target.value}))} className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="At least 10 characters"/><button type="button" onClick={()=>setShowManufacturerPassword(value=>!value)} className="rounded-lg border border-[#E5E7EB] px-3 text-xs font-semibold text-[#111827]">{showManufacturerPassword?"Hide":"Show"}</button><button type="button" onClick={()=>{const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";const bytes=crypto.getRandomValues(new Uint32Array(16));const password=Array.from(bytes,v=>chars[v%chars.length]).join("")+"9A!";setNewManufacturer(current=>({...current,password}));setShowManufacturerPassword(true);}} className="rounded-lg border border-[#E5E7EB] px-3 text-xs font-semibold text-[#111827]">Generate</button></div><p className="mt-1 text-xs text-[#6B7280]">Use uppercase, lowercase, number and symbol. No spaces.</p></label><div className="flex justify-end gap-2 pt-2"><button type="button" onClick={closeManufacturerModal} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button><button type="submit" className="rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Create account</button></div></form>}</div></div>}
{showAddAmbassador && module==="ambassadors" && <div className="fixed inset-0 z-[100] grid place-items-center bg-[#111827]/40 p-4" onClick={()=>{setShowAddAmbassador(false);setCreatedCredentials(null);setNewAmbassador({name:"",email:"",phone:"",college:"",password:""});setShowAmbassadorPassword(false);}}><div role="dialog" aria-modal="true" aria-labelledby="add-ambassador-title" className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-2xl" onClick={event=>event.stopPropagation()}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">Partner accounts</p><h2 id="add-ambassador-title" className="mt-1 text-xl font-semibold text-[#111827]">Add an Ambassador</h2><p className="mt-1 text-sm text-[#6B7280]">Create an active account with a unique referral code.</p></div><button type="button" onClick={()=>{setShowAddAmbassador(false);setNewAmbassador(current=>({...current,password:""}));setShowAmbassadorPassword(false);}} aria-label="Close" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={17}/></button></div>{createdCredentials ? <div className="mt-5 space-y-3"><div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#111827]">Ambassador account created</p><p className="mt-2 text-xs text-[#6B7280]">The account is ready. The Ambassador can sign in using the email address and password you entered.</p><div className="mt-3 grid gap-2 text-sm"><p><span className="text-[#6B7280]">Name:</span> <strong>{createdCredentials.name}</strong></p><p><span className="text-[#6B7280]">Email:</span> <strong>{createdCredentials.email}</strong></p><p><span className="text-[#6B7280]">Referral code:</span> <strong>{createdCredentials.referralCode}</strong></p></div></div><button type="button" onClick={()=>{setShowAddAmbassador(false);setCreatedCredentials(null);setShowAmbassadorPassword(false);setNewAmbassador({name:"",email:"",phone:"",college:DEFAULT_COLLEGES[0],password:""});}} className="w-full rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Done</button></div> : <form className="mt-5 space-y-4" onSubmit={event=>{event.preventDefault();const password=newAmbassador.password;if(password.length<10||/\s/.test(password)||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password)){setNotice("Password must be at least 10 characters and include uppercase, lowercase, a number and a symbol, with no spaces.");return;}const result=createAdminAmbassadorAccount({...newAmbassador,college:newAmbassador.college||DEFAULT_COLLEGES[0]||""});if(!result.ok){setNotice(result.error||"Ambassador account could not be created.");return;}setCreatedCredentials({name:result.account!.name,email:result.account!.email,referralCode:result.account!.referralCode});setNewAmbassador(current=>({...current,password:""}));setShowAmbassadorPassword(false);setNotice("Ambassador account created successfully. The entered password is connected to Ambassador sign-in.");refreshRecords();}}><label className="block"><span className="text-xs font-semibold text-[#111827]">Full name *</span><input required minLength={2} value={newAmbassador.name} onChange={event=>setNewAmbassador(current=>({...current,name:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="Ambassador name"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Email address *</span><input required type="email" value={newAmbassador.email} onChange={event=>setNewAmbassador(current=>({...current,email:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="name@example.com"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Phone number</span><input type="tel" value={newAmbassador.phone} onChange={event=>setNewAmbassador(current=>({...current,phone:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="Optional"/></label><label className="block"><span className="text-xs font-semibold text-[#111827]">College / Campus *</span><select required value={newAmbassador.college||DEFAULT_COLLEGES[0]||""} onChange={event=>setNewAmbassador(current=>({...current,college:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]">{listAvailableColleges().map(col=><option key={col} value={col}>{col}</option>)}</select></label><label className="block"><span className="text-xs font-semibold text-[#111827]">Password *</span><div className="mt-1.5 flex gap-2"><div className="relative min-w-0 flex-1"><input required type={showAmbassadorPassword?"text":"password"} minLength={10} value={newAmbassador.password ?? ""} onChange={event=>setNewAmbassador(current=>({...current,password:event.target.value}))} autoComplete="new-password" className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 pr-11 text-sm text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" placeholder="Enter a strong initial password"/><button type="button" onClick={()=>setShowAmbassadorPassword(value=>!value)} aria-label={showAmbassadorPassword?"Hide password":"Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#6B7280]">{showAmbassadorPassword?"Hide":"Show"}</button></div><button type="button" onClick={()=>{const generated="Mp!"+crypto.randomUUID().replace(/-/g,"").slice(0,12)+"9A";setNewAmbassador(current=>({...current,password:generated}));setShowAmbassadorPassword(true);}} className="shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]">Generate strong password</button></div><p className="mt-1.5 text-[11px] leading-4 text-[#6B7280]">At least 10 characters, including uppercase, lowercase, a number and a symbol. Spaces are not allowed.</p></label><div className="flex justify-end gap-2 pt-2"><button type="button" onClick={()=>{setShowAddAmbassador(false);setNewAmbassador(current=>({...current,password:""}));setShowAmbassadorPassword(false);}} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button><button type="submit" className="rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Create account</button></div></form>}</div></div>}
{acceptModalApp && module==="ambassadors" && <CreateAmbassadorAccountModal application={acceptModalApp} onClose={()=>setAcceptModalApp(null)} onCreated={({name,referralCode})=>{setNotice(`Account Created Successfully for ${name}. Application marked Approved and account Active (${referralCode}).`);refreshRecords();}}/>}
{rejectModalApp && module==="ambassadors" && <RejectApplicationModal application={rejectModalApp} onClose={()=>setRejectModalApp(null)} onRejected={({name})=>{setRejectModalApp(null);setNotice(`Rejected ${name}. Application status updated to Rejected.`);refreshRecords();}}/>}
    <section className="admin-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold text-[#111827]">{module==="histories"?historyTab+" history":module==="orders"?"All customer orders":module==="customers"?"Registered customers":module==="ambassadors"?"Ambassador accounts and applications":"Manufacturer accounts and applications"}</h2><p className="mt-1 text-xs text-[#6B7280]">{filtered.length} records shown</p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records..." className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-3 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35] sm:w-56"/></label>
          <label className="relative"><Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="w-full appearance-none rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-8 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35] sm:w-40"><option value="All">All records</option>{Array.from(new Set(module==="orders"?rows.flatMap(r=>[r.payment,r.status]):rows.flatMap(r=>Object.values(r)))).filter(v=>["Active","Inactive","Approved","Pending application","Available","Low stock","Out of stock","Completed","Pending","Failed","Paid","In production","Quality check","Dispatched","Rejected","Customer","Ambassador","Manufacturer","Admin","System","Order Placed","Order Confirmed","Manufacturer Processing","Production","Packaging","Dispatch","Delivery","Delivered","Cancelled","Confirmed","Refunded","Gallery","Text","Existing college","New college"].includes(v)).map(v=><option key={v} value={v}>{v}</option>)}</select><ChevronDown size={13} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280]"/></label>
        </div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left"><thead><tr className="bg-[#F8F9FA]">{columns.map(col=><th key={col} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">{col==="id"?"ID":col==="productName"?"Product":col==="orderNumber"?"Order ID":col==="customer"?"Customer":col==="customerId"?"Customer ID":col==="postTitle"?"Post title":col==="postType"?"Post type":col==="collegeName"?"College name":col==="publishedDate"?"Published date":col==="notifiedAmbassadors"?"Notified ambassadors":col==="postDetails"?"Post details":col.replace(/([A-Z])/g," $1")}</th>)}{module!=="orders"&&<th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Action</th>}</tr></thead><tbody className="divide-y divide-[#E5E7EB]">{filtered.map((row,i)=><tr key={row.id||i} onClick={module==="orders"?()=>router.push(`/admin/dashboard/orders/${row.id}`):module==="customers"?()=>router.push(`/admin/dashboard/customers/${row.id}`):module==="ambassadors"?()=>router.push(`/admin/dashboard/ambassadors/${row.id}`):module==="manufacturers"?()=>router.push(`/admin/dashboard/manufacturers/${row.id}`):module==="histories"&&historyTab==="Posts"?()=>{const found=adminPosts.find((p)=>p.id===row.id);if(found)setSelectedPost(found);else setSelected(row);}:undefined} onKeyDown={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"||(module==="histories"&&historyTab==="Posts")?(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();if(module==="histories"&&historyTab==="Posts"){const found=adminPosts.find((p)=>p.id===row.id);if(found)setSelectedPost(found);else setSelected(row);return;}router.push(module==="orders"?`/admin/dashboard/orders/${row.id}`:module==="customers"?`/admin/dashboard/customers/${row.id}`:module==="ambassadors"?`/admin/dashboard/ambassadors/${row.id}`:`/admin/dashboard/manufacturers/${row.id}`);}}:undefined} tabIndex={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"||(module==="histories"&&historyTab==="Posts")?0:undefined} role={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"||(module==="histories"&&historyTab==="Posts")?"link":undefined} aria-label={module==="orders"?`View details for order ${row.id}`:module==="customers"?`View profile for ${row.name}`:module==="ambassadors"?`View ambassador profile for ${row.name}`:module==="manufacturers"?`View manufacturer profile for ${row.name}`:module==="histories"&&historyTab==="Posts"?`View published post ${row.postTitle}`:undefined} className={`hover:bg-[#FFF4F0]/60 ${module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"||(module==="histories"&&historyTab==="Posts")?"cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#FF5C35]":""}`}>{columns.map((col)=><td key={col} className="max-w-[230px] px-4 py-3 text-sm text-[#6B7280]">{module==="orders"&&col==="productName"?<div className="flex min-w-[190px] items-center gap-3"><div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F8F9FA]">{row.productImage?<NextImage unoptimized width={400} height={300} src={catalogueImageSrc(row.productImage)} alt={row.productName} className="h-full w-full object-cover"/>:null}</div><span className="line-clamp-2 font-medium text-[#111827]">{row.productName || "Product"}</span></div>:module==="orders"&&col==="orderNumber"?<span className="font-semibold text-[#111827]">{row.orderNumber}</span>:module==="orders"&&col==="customer"?<span className="font-medium text-[#111827]">{row.customer}</span>:col==="status"||col==="payment"||col==="postType"||col==="collegeType"?<Pill value={row[col]}/>:<span className={col==="id"||col==="postTitle"?"font-semibold text-[#111827]":""}>{row[col]}</span>}</td>)}{module!=="orders"&&<td className="px-4 py-3" onClick={(event)=>event.stopPropagation()}>{module==="customers"?<div className="flex items-center gap-2"><button onClick={()=>router.push(`/admin/dashboard/customers/${row.id}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#111827] hover:bg-[#F8F9FA]"><Eye size={13}/> View</button>{actionButton(row)}</div>:module==="ambassadors"?actionButton(row):module==="manufacturers"?actionButton(row):module==="histories"?<button onClick={()=>{if(historyTab==="Posts"){const found=adminPosts.find((p)=>p.id===row.id);if(found){setSelectedPost(found);return;}}setSelected(row);}} className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#111827] hover:bg-[#F8F9FA]"><Eye size={13}/> Details</button>:actionButton(row)}</td>}</tr>)}{filtered.length===0&&<tr><td colSpan={columns.length+(module==="orders"?0:1)} className="px-4 py-10 text-center text-sm text-[#6B7280]">No matching records found.</td></tr>}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-[#E5E7EB] px-4 py-3 text-[11px] text-[#6B7280]"><span>Showing {filtered.length} of {rows.length} records</span><span>Operational records</span></div>
    </section>

    {module==="orders" && <section className="admin-card p-5"><h3 className="font-semibold text-[#111827]">Order lifecycle</h3><div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">{ORDER_STAGES.map((s,i)=><span key={s} className="flex items-center gap-2"><span className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-2 text-[#111827]">{s}</span>{i!==7&&<span>→</span>}</span>)}</div><p className="mt-3 text-xs text-[#6B7280]">Use the three-dot action menu to move an order one stage forward or back. Reverting requires a reason, and delivered orders cannot be moved back. Every change updates the shared order record and activity history.</p></section>}
    {module==="histories" && <p className="text-xs text-[#6B7280]">History records are immutable in the live system. This view shows recorded customer, ambassador, manufacturer, stock and order actions. Existing customer and order records are retained; activity entries are append-only in this browser preview.</p>}

    {selected && <div className="fixed inset-0 z-[80] grid place-items-center bg-[#111827]/40 p-4" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xl" onClick={e=>e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wider text-[#6B7280]">Record details</p><h3 className="mt-1 text-lg font-semibold text-[#111827]">{selected.name||selected.customer||selected.activity||selected.id}</h3></div><button onClick={()=>setSelected(null)} className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={18}/></button></div>{module==="orders"&&<div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Customer details</p><p className="mt-2 text-sm font-semibold text-[#111827]">{selected.customer}</p><p className="mt-1 text-xs text-[#6B7280]">{selected.customerEmail}</p><p className="mt-1 text-xs text-[#6B7280]">{selected.customerPhone}</p></div>
        <div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Order summary</p><p className="mt-2 text-sm font-semibold text-[#111827]">{selected.item}</p><p className="mt-1 text-xs text-[#6B7280]">Order date: {selected.orderDate}</p><p className="mt-1 text-xs text-[#6B7280]">Order ID: {selected.id}</p></div>
      </div>
      <div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Pricing &amp; payment</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span className="text-[#6B7280]">Subtotal</span><strong className="text-right text-[#111827]">{selected.subtotal}</strong><span className="text-[#6B7280]">Tax</span><strong className="text-right text-[#111827]">{selected.tax}</strong><span className="text-[#6B7280]">Total amount</span><strong className="text-right text-[#111827]">{selected.amount}</strong><span className="text-[#6B7280]">Payment method</span><strong className="text-right text-[#111827]">{selected.paymentMethod}</strong><span className="text-[#6B7280]">Payment status</span><span className="text-right"><Pill value={selected.payment}/></span></div></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Fulfilment</p><p className="mt-2 text-xs text-[#6B7280]">Assigned manufacturer</p><p className="mt-1 text-sm font-semibold text-[#111827]">{selected.manufacturer}</p><p className="mt-3 text-xs text-[#6B7280]">Order status</p><div className="mt-1"><Pill value={selected.status}/></div></div><div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Expected date</p><p className="mt-2 text-sm font-semibold text-[#111827]">{selected.expected}</p><p className="mt-1 text-[11px] text-[#6B7280]">Expected fulfilment date</p></div></div>
      <div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] uppercase tracking-wider text-[#6B7280]">Delivery address</p><p className="mt-2 text-xs leading-5 text-[#6B7280]">{selected.deliveryAddress}</p></div>
    </div>}
    <div className="mt-4 divide-y divide-[#E5E7EB]">{Object.entries(selected).map(([k,v])=><div key={k} className="flex justify-between gap-4 py-2.5 text-xs"><span className="capitalize text-[#6B7280]">{k.replace(/([A-Z])/g," $1")}</span><span className="max-w-[65%] text-right font-medium text-[#111827]">{v}</span></div>)}</div><p className="mt-4 rounded-lg bg-[#F8F9FA] p-3 text-[11px] leading-5 text-[#6B7280]">Customer, payment and audit details will be displayed from shared records when available.</p></div></div>}

    {selectedPost && (
      <div className="fixed inset-0 z-[90] grid place-items-center bg-[#111827]/40 p-4" onClick={() => setSelectedPost(null)}>
        <div role="dialog" aria-modal="true" aria-labelledby="post-history-detail-title" className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-2xl space-y-5" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                {(selectedPost.postType ?? (selectedPost.images.length > 0 ? "gallery" : "text")) === "gallery" ? "Gallery Post" : "Text Post"} · {selectedPost.college}
              </p>
              <h3 id="post-history-detail-title" className="mt-1 text-lg font-semibold text-[#111827]">{selectedPost.title}</h3>
              <p className="mt-1 text-xs text-[#6B7280]">
                Published {new Date(selectedPost.publishedAt || selectedPost.createdAt).toLocaleString("en-IN")} by {selectedPost.createdBy}
              </p>
            </div>
            <button type="button" onClick={() => setSelectedPost(null)} aria-label="Close post details" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA] cursor-pointer"><X size={18} /></button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[#6B7280]">Post Type</p><p className="mt-1 font-semibold text-[#111827]">{(selectedPost.postType ?? (selectedPost.images.length > 0 ? "gallery" : "text")) === "gallery" ? "Gallery" : "Text"}</p></div>
            <div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[#6B7280]">College Name</p><p className="mt-1 font-semibold text-[#111827]">{selectedPost.college}</p></div>
            <div className="rounded-xl bg-[#F8F9FA] p-3"><p className="text-[#6B7280]">Notified Ambassadors</p><p className="mt-1 font-semibold text-[#111827]">{selectedPost.ambassadorIds.length} active</p></div>
          </div>

          {selectedPost.caption && (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Post Details / Content</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#111827]">{selectedPost.caption}</p>
            </div>
          )}

          {selectedPost.images.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-[#111827]">Post Images ({selectedPost.images.length})</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {selectedPost.images.map((img) => (
                  <div key={img.id} className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]">
                    <div className="aspect-[4/3] bg-[#F8F9FA]"><NextImage unoptimized width={400} height={300} src={img.url} alt={img.title} className="h-full w-full object-contain" /></div>
                    <p className="truncate border-t border-[#E5E7EB] px-2.5 py-1.5 text-[11px] font-medium text-[#111827]">{img.title}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#E5E7EB] p-4">
            <p className="text-xs font-semibold text-[#111827]">Notified College Ambassadors ({selectedPost.ambassadorIds.length})</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedPost.ambassadorNames.map((name, idx) => (
                <span key={`${selectedPost.ambassadorIds[idx] || name}-${idx}`} className="rounded-full bg-[#FFF4F0] px-3 py-1 text-xs font-medium text-[#111827]">{name}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    )}
  </div>;
}
