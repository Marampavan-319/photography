"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ElementType } from "react";
import { AdminCataloguePage } from "@/components/admin/AdminCataloguePage";
import { AdminStockPage } from "@/components/admin/AdminStockPage";
import { AdminPaymentsPage } from "@/components/admin/AdminPaymentsPage";
import {
  Search, Filter, Eye, X, UserPlus, UserRound, Package,
  ShoppingBag, Users, Store, CreditCard, History, ChevronDown,
  ShieldCheck, AlertCircle, MoreHorizontal
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  approveAmbassadorApplication,
  createAdminAmbassadorAccount,
  createManufacturerAccount,
  readManufacturerAccounts,
  setManufacturerAccountStatus,
  countOrderUploadedPhotos,
  listManufacturerCustomers,
  listManufacturerOrders,
  listPortalActivity,
  MANUFACTURER_ORDER_STAGES,
  readApplications,
  readApprovedAmbassadors,
  rejectAmbassadorApplication,
  setAmbassadorAccountStatus,
  setCustomerAccountStatus,
  updateManufacturerOrderStage,
} from "@/lib/portal-data";

type ModuleKey = "products" | "stock" | "orders" | "customers" | "ambassadors" | "manufacturers" | "payments" | "histories";
type Row = Record<string, string>;
const products: Row[] = [];
const productImageFor = (_row: Row) => "";
function ProductThumbnail({ row }: { row: Row }) {
  return <span className="h-10 w-10 shrink-0 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3]" aria-label={row.name} />;
}
const ordersSeed: Row[] = [];
const ambassadorsSeed: Row[] = [];
const manufacturersSeed: Row[] = [];
const stockHistory: Row[] = [];
const paymentsSeed: Row[] = [];
const config: Record<ModuleKey, { title:string; eyebrow:string; description:string; icon:ElementType }> = {
  products:{title:"Products & Combos",eyebrow:"Catalogue",description:"A read-only view of the shared catalogue, product variants, official prices and stock visibility.",icon:Package},
  stock:{title:"Stock Management",eyebrow:"Inventory",description:"Monitor stock quantities and stock history across every product and variant. Admin access is read-only.",icon:Package},
  orders:{title:"Orders Management",eyebrow:"Fulfilment",description:"Monitor the complete order lifecycle, identify delays and review order history.",icon:ShoppingBag},
  customers:{title:"Customer Management",eyebrow:"Accounts",description:"View customer profiles and order summaries; activate or deactivate access without deleting linked records.",icon:Users},
  ambassadors:{title:"Ambassador Management",eyebrow:"Partners",description:"Review applications, manage ambassador access and inspect referral and commission performance.",icon:UserRound},
  manufacturers:{title:"Manufacturer Management",eyebrow:"Production partners",description:"Review applications, manage manufacturer access and inspect production activity.",icon:Store},
  payments:{title:"Payments Management",eyebrow:"Finance",description:"Payment and payout records remain unavailable until a payment provider and commission rules are connected.",icon:CreditCard},
  histories:{title:"History Management",eyebrow:"Audit trail",description:"Browse separate history sections for customers, ambassadors, manufacturers, orders, payments and Admin actions.",icon:History},
};

function Pill({value}:{value:string}) {
  const neutral = ["Active","Available","Completed","Paid","Dispatched","Delivered"].includes(value);
  const warning = ["Pending","Pending application","Low stock","In production","Order placed","Order confirmed","Quality check","Delayed"].includes(value);
  const danger = ["Inactive","Failed","Out of stock","Cancelled","Rejected"].includes(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${neutral?"border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]":warning?"border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]":danger?"border-[#E9DAD6] bg-[#F8F0EE] text-[#8B625B]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{value}</span>;
}
function Stat({label,value,description}:{label:string;value:string;description?:string}) { return <div className="admin-card p-4"><p className="text-xs text-[#77736D]">{label}</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{value}</p>{description && <p className="mt-1 text-xs leading-5 text-[#99938B]">{description}</p>}</div>; }

const ORDER_STAGES = MANUFACTURER_ORDER_STAGES;
const stageIndexFor = (status: string) => ORDER_STAGES.indexOf(status as (typeof ORDER_STAGES)[number]);

function OrderStageActions({ row, open, onToggle, onClose, onChange }: { row: Row; open: boolean; onToggle: () => void; onClose: () => void; onChange: (stage: string, mode: "advance" | "revert", reason?: string) => void }) {
  const [mode,setMode] = useState<"advance"|"revert"|null>(null);
  const [target,setTarget] = useState("");
  const [reason,setReason] = useState("");
  useEffect(() => { if (!open) { setMode(null); setTarget(""); setReason(""); } }, [open]);
  const currentIndex = stageIndexFor(row.status);
  const available = mode === "advance"
    ? currentIndex >= 0 ? ORDER_STAGES.slice(currentIndex + 1, currentIndex + 2) : []
    : mode === "revert" && row.status !== "Delivered"
      ? ORDER_STAGES.slice(Math.max(0,currentIndex - 1), Math.max(0,currentIndex))
      : [];
  const close = () => { onClose(); setMode(null); setTarget(""); setReason(""); };
  return <div className="relative" data-order-action-menu>
    <button type="button" aria-label={`Order actions for ${row.id}`} onClick={onToggle} className="grid h-8 w-8 place-items-center rounded-lg border border-[#E6E2DC] text-[#625A53] hover:bg-[#F4F1ED]"><MoreHorizontal size={17}/></button>
    {open && <div className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-[#E6E2DC] bg-white p-1.5 shadow-xl">
      {!mode ? <>
        <button type="button" onClick={()=>setMode("advance")} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#45413D] hover:bg-[#F7F6F3]">Advance stage <span className="ml-auto text-[#99938B]">›</span></button>
        <button type="button" onClick={()=>setMode("revert")} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-xs font-medium text-[#45413D] hover:bg-[#F7F6F3]">Revert stage <span className="ml-auto text-[#99938B]">›</span></button>
      </> : <>
        <div className="flex items-center justify-between border-b border-[#EEEAE5] px-2 pb-2 pt-1"><span className="text-xs font-semibold text-[#45413D]">{mode==="advance"?"Select next stage":"Select completed stage"}</span><button type="button" onClick={()=>setMode(null)} className="text-[11px] text-[#8B8178] hover:underline">Back</button></div>
        <div className="max-h-56 overflow-y-auto py-1">
          {available.length ? available.map(stage=><button type="button" key={stage} onClick={()=>{if(mode==="advance"){onChange(stage,"advance");close();}else{setTarget(stage);setMode(null);}}} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-[#625A53] hover:bg-[#F4F1ED]">{stage}</button>) : <p className="px-3 py-3 text-xs leading-5 text-[#99938B]">{mode==="advance"?"This order is already at the final stage.":"There are no completed stages before the current stage."}</p>}
        </div>
      </>}
    </div>}
    {target && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#292725]/40 p-4" onClick={close}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-2xl" onClick={e=>e.stopPropagation()}>
        <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wider text-[#99938B]">Revert order stage</p><h3 className="mt-1 text-lg font-semibold text-[#34312E]">{row.id}</h3></div><button type="button" onClick={close} className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={17}/></button></div>
        <div className="mt-4 rounded-xl bg-[#F7F6F3] p-3 text-xs"><p className="text-[#99938B]">Revert to completed stage</p><p className="mt-1 font-semibold text-[#45413D]">{target}</p></div>
        <label className="mt-4 block text-xs font-medium text-[#625A53]">Reason for reverting <span className="text-[#8B625B]">*</span><textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} placeholder="Explain why this order needs to move back..." className="mt-2 w-full resize-none rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-xs outline-none focus:border-[#B9AFA5]"/></label>
        <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs text-[#625A53]">Cancel</button><button type="button" disabled={!reason.trim()} onClick={()=>{onChange(target,"revert",reason.trim());close();}} className="rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Confirm revert</button></div>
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

function AdminModuleContent({ module }: { module: ModuleKey }) {
  const router = useRouter();
  const meta = config[module];
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("All");
  const [orderRows,setOrderRows] = useState<Row[]>([]);
  const [customerRows,setCustomerRows] = useState<Row[]>([]);
  const [histories,setHistories] = useState<Record<string, Row[]>>({
    Customers: [], Ambassadors: [], Manufacturers: [], Orders: [], Payments: [], Admin: [],
  });
  const [ambassadorRows,setAmbassadorRows] = useState<Row[]>([]);
  const [manufacturerRows,setManufacturerRows] = useState<Row[]>([]);
  const [paymentRows,setPaymentRows] = useState<Row[]>([]);
  const [paymentParty,setPaymentParty] = useState<"Ambassadors"|"Manufacturers">("Ambassadors");
  const [paymentStatus,setPaymentStatus] = useState<"All"|"Pending"|"Completed"|"Failed">("All");
  const [historyTab,setHistoryTab] = useState("Customers");
  const [stockTab,setStockTab] = useState<"overview"|"history">("overview");
  const stock = products;
  const [selected,setSelected] = useState<Row|null>(null);
  const [notice,setNotice] = useState("");
  const [showAddAmbassador,setShowAddAmbassador] = useState(false);
  const [newAmbassador,setNewAmbassador] = useState({ name: "", email: "", phone: "" });
  const [createdCredentials,setCreatedCredentials] = useState<{ name: string; email: string; referralCode: string; password: string } | null>(null);
  const [showAddManufacturer,setShowAddManufacturer] = useState(false);
  const [newManufacturer,setNewManufacturer] = useState({ name: "", email: "", phone: "" });
  const [manufacturerCredentials,setManufacturerCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const [openOrderMenuId,setOpenOrderMenuId] = useState<string|null>(null);

  function refreshRecords() {
    const customers = listManufacturerCustomers().map((customer) => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone || "",
      city: customer.city || "",
      orders: String(customer.orderCount),
      spent: formatINR(customer.totalSpend),
      status: customer.status || "Active",
      deliveryAddress: "Saved addresses are private to the customer account.",
    }));
    setCustomerRows(customers);

    const customerIdsByEmail = new Map(customers.map((customer) => [customer.email.toLowerCase(), customer.id]));
    const orders = listManufacturerOrders().map((order) => ({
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
      manufacturer: "Not assigned",
      status: order.status,
      expected: order.estimatedDispatch,
      deliveryAddress: order.deliveryAddress,
    }));
    setOrderRows(orders);

    const accounts = readApprovedAmbassadors();
    const applications = readApplications();
    const profiles = (() => {
      try { return JSON.parse(window.localStorage.getItem("mp_ambassadors_v1") || "[]") as Array<Record<string, unknown>>; }
      catch { return []; }
    })();
    const accountRows: Row[] = accounts.map((account) => {
      const profile = profiles.find((item) => item.id === account.id || String(item.email || "").toLowerCase() === account.email.toLowerCase());
      return {
        id: account.id,
        name: account.name,
        email: account.email,
        phone: String(profile?.phone || ""),
        social: String(profile?.social || ""),
        about: String(profile?.bio || ""),
        referralCode: account.referralCode,
        status: account.active === false ? "Inactive" : "Active",
        recordType: "account",
      };
    });
    const applicationRows: Row[] = applications
      .filter((application) => application.status !== "Approved")
      .map((application) => ({
        id: application.id,
        name: application.name,
        email: application.email,
        phone: application.phone,
        social: application.social,
        about: application.about,
        submittedAt: application.submittedAt,
        reviewNotes: application.reviewNotes || "",
        status: application.status === "Pending" ? "Pending application" : "Rejected",
        recordType: "application",
      }));
    setAmbassadorRows([...accountRows, ...applicationRows]);

    setManufacturerRows(readManufacturerAccounts().map(account => ({
      id: account.id, name: account.name, email: account.email, phone: account.phone || "",
      joined: new Date(account.createdAt).toLocaleDateString("en-IN"),
      status: account.active ? "Active" : "Inactive", recordType: "account",
    })));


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
    setHistories({
      Customers: activityRows.filter((row) => /customer/i.test(row.action)),
      Ambassadors: activityRows.filter((row) => /ambassador/i.test(row.action)),
      Manufacturers: activityRows.filter((row) => /manufacturer|stock|support ticket/i.test(row.action)),
      Orders: activityRows.filter((row) => /order/i.test(row.action)),
      Payments: activityRows.filter((row) => /payment|payout|commission/i.test(row.action)),
      Admin: activityRows.filter((row) => row.portal === "Admin"),
    });
  }

  useEffect(() => {
    const refresh = () => refreshRecords();
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest("[data-order-action-menu]")) setOpenOrderMenuId(null);
    };
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenOrderMenuId(null); };
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const paymentPartyRows = paymentRows.filter(row=>row.type.startsWith(paymentParty==="Ambassadors"?"Ambassador":"Manufacturer"));
  const rows = module==="products" ? products : module==="stock" ? (stockTab==="history" ? stockHistory : stock) : module==="orders" ? orderRows : module==="customers" ? customerRows : module==="ambassadors" ? ambassadorRows : module==="manufacturers" ? manufacturerRows : module==="payments" ? paymentPartyRows.filter(row=>paymentStatus==="All"||row.status===paymentStatus) : histories[historyTab];
  const filtered = useMemo(()=>rows.filter(row=>{
    const searchable = module === "orders"
      ? [row.productName, row.orderNumber, row.customer, row.customerId, row.payment, row.status]
      : Object.values(row);
    return searchable.join(" ").toLowerCase().includes(query.toLowerCase()) && (filter==="All" || searchable.includes(filter));
  }),[rows,query,filter,module]);
  const columns = module === "orders"
    ? ["productName", "orderNumber", "customer", "customerId", "payment", "status"]
    : rows.length ? Object.keys(rows[0]).filter((key)=>key!=="recordType") : [];

  const updateStatus = (row: Row, status: "Active" | "Inactive") => {
    if (status === "Inactive" && !window.confirm(`Deactivate access for ${row.name || row.email || "this account"}? Linked orders and history will be retained.`)) return;
    if (module === "customers") {
      const result = setCustomerAccountStatus(row.email, status === "Active");
      if (!result.ok) setNotice(result.error || "Customer status could not be updated.");
      else setNotice(`Customer account ${status.toLowerCase()}. Existing orders and history were retained.`);
    } else if (module === "ambassadors" && row.recordType === "account") {
      setAmbassadorAccountStatus(row.id, status === "Active");
      setNotice(`Ambassador access ${status.toLowerCase()}. Referral and commission history were retained.`);
    } else if (module === "manufacturers" && row.recordType === "account") {
      const result = setManufacturerAccountStatus(row.id, status === "Active");
      setNotice(result.ok ? `Manufacturer portal access ${status.toLowerCase()}. Related records were retained.` : result.error || "Manufacturer access could not be updated.");
    }
    refreshRecords();
  };

  const decideApplication = (row: Row, decision: "Approved" | "Rejected") => {
    if (decision === "Approved") {
      const result = approveAmbassadorApplication(row.id);
      if (!result.application) setNotice("This application is no longer pending or could not be approved.");
      else setNotice(`Approved ${row.name}. Referral account ${result.account?.referralCode || ""} created.`);
    } else {
      const reason = window.prompt("Enter a reason for rejecting this Ambassador application:");
      if (!reason?.trim()) {
        setNotice("A reason is required. The application was not rejected.");
        return;
      }
      rejectAmbassadorApplication(row.id, reason.trim());
      setNotice(`Rejected ${row.name}. The review note and application record were retained.`);
    }
    refreshRecords();
  };

  const actionButton = (row:Row) => {
    if(module==="orders") return <OrderStageActions row={row} open={openOrderMenuId===row.id} onToggle={()=>setOpenOrderMenuId(current=>current===row.id?null:row.id)} onClose={()=>setOpenOrderMenuId(null)} onChange={(stage,mode,reason)=>{
      const result=updateManufacturerOrderStage(row.id,stage as (typeof MANUFACTURER_ORDER_STAGES)[number],reason);
      if(!result.ok) setNotice(result.error || "Order stage could not be updated.");
      else setNotice(`Order ${row.orderNumber} updated to ${stage}.`);
      refreshRecords();
    }}/>;
    if(module==="ambassadors") {
      if(row.recordType==="application" && row.status==="Pending application") return <div className="flex gap-1"><button onClick={()=>decideApplication(row,"Approved")} className="rounded-lg bg-[#756B63] px-2.5 py-1.5 text-xs font-medium text-white">Approve</button><button onClick={()=>decideApplication(row,"Rejected")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">Reject</button></div>;
      if(row.recordType==="account") return <button onClick={()=>updateStatus(row,row.status==="Active"?"Inactive":"Active")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">{row.status==="Active"?"Remove access":"Restore access"}</button>;
    }
    if(module==="customers") return <button onClick={()=>updateStatus(row,row.status==="Active"?"Inactive":"Active")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">{row.status==="Active"?"Deactivate":"Reactivate"}</button>;
    if(module==="manufacturers" && row.recordType==="account") return <button onClick={()=>updateStatus(row,row.status==="Active"?"Inactive":"Active")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">{row.status==="Active"?"Remove access":"Restore access"}</button>;
    if(module==="payments" && row.status==="Pending") return null;
    return <button onClick={()=>setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View</button>;
  };

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex items-start gap-3"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><meta.icon size={20}/></span><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">{meta.eyebrow}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{meta.title}</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">{meta.description}</p></div></div>
      <span className="w-fit rounded-full border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs text-[#77736D]">{module==="manufacturers" ? "Live manufacturer accounts" : module==="payments" ? "Payment provider not connected" : "Live customer records"}</span>
    </div>
    {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-[#DED7CF] bg-[#F5F2EE] p-3 text-xs leading-5 text-[#625A53]"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

    {module==="products" && <><div className="grid gap-3 sm:grid-cols-3"><Stat label="Catalogue products" value="6"/><Stat label="Product categories" value="6"/><Stat label="Themed Studio Editions" value="10"/></div><div className="admin-card p-4"><h2 className="font-semibold text-[#34312E]">Catalogue permissions</h2><p className="mt-1 text-sm text-[#77736D]">Admin can inspect products, variants, official prices and availability. Adding products, editing catalogue details, changing prices or changing availability is not permitted in this view.</p></div></>}
    {module==="stock" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total stock units" value="0"/><Stat label="Available variants" value="0"/><Stat label="Low-stock variants" value="0"/><Stat label="Out of stock" value="0"/></div><div className="admin-card p-4"><div className="flex items-start gap-2"><ShieldCheck size={18} className="mt-0.5 text-[#756B63]"/><div><h2 className="font-semibold text-[#34312E]">Read-only inventory monitoring</h2><p className="mt-1 text-sm text-[#77736D]">Manufacturers update stock using Add Stock and Remove Stock operations. Admin can inspect quantities and stock history but cannot change inventory. The same low-stock threshold applies to all variants.</p></div></div></div><div className="flex flex-wrap gap-2 border-b border-[#E6E2DC] pb-2"><button onClick={()=>{setStockTab("overview");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-xs font-medium ${stockTab==="overview"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}>Stock Overview</button><button onClick={()=>{setStockTab("history");setQuery("");setFilter("All");}} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium ${stockTab==="history"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}><History size={14}/> Stock History</button></div></>}
    {module==="orders" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total orders" value={orderRows.length.toLocaleString("en-IN")}/><Stat label="Pending" value={orderRows.filter((row)=>/pending|placed|confirmed/i.test(row.status||"")).length.toLocaleString("en-IN")}/><Stat label="In production" value={orderRows.filter((row)=>/production/i.test(row.status||"")).length.toLocaleString("en-IN")}/><Stat label="Need attention" value="0"/></div>}
    {module==="customers" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total customers" value={customerRows.length.toLocaleString("en-IN")} description="All customer accounts registered in this application."/><Stat label="Active accounts" value={customerRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")} description="Customers who can currently sign in and place orders."/><Stat label="Deactivated accounts" value={customerRows.filter((row)=>row.status==="Inactive").length.toLocaleString("en-IN")} description="Customers whose access has been temporarily switched off."/><Stat label="Customers with orders" value={customerRows.filter((row)=>Number(row.orders)>0).length.toLocaleString("en-IN")} description="Registered customers who have placed at least one order."/></div><div className="rounded-xl border border-[#E6E2DC] bg-white p-4"><h2 className="text-sm font-semibold text-[#34312E]">Important: deactivating a customer</h2><p className="mt-1 text-sm leading-6 text-[#77736D]">Deactivating an account only stops that customer from accessing their account. It does not erase their profile, orders, uploaded photos, support conversations or payment records. This keeps existing orders and records available for customer service and tracking. You can reactivate the account later.</p></div></>}
    {module==="ambassadors" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total ambassadors" value={ambassadorRows.filter((row)=>row.recordType==="account").length.toLocaleString("en-IN")}/><Stat label="Active" value={ambassadorRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")}/><Stat label="Pending applications" value={ambassadorRows.filter((row)=>row.status==="Pending application").length.toLocaleString("en-IN")}/><Stat label="Rejected applications" value={ambassadorRows.filter((row)=>row.status==="Rejected").length.toLocaleString("en-IN")}/></div>}
    {module==="manufacturers" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total manufacturers" value={manufacturerRows.length.toLocaleString("en-IN")}/><Stat label="Active" value={manufacturerRows.filter((row)=>row.status==="Active").length.toLocaleString("en-IN")}/><Stat label="Pending applications" value={manufacturerRows.filter((row)=>row.status==="Pending application").length.toLocaleString("en-IN")}/><Stat label="Inactive" value={manufacturerRows.filter((row)=>row.status==="Inactive").length.toLocaleString("en-IN")}/></div>}
    {module==="payments" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total tracked payments" value={paymentRows.reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Needs payment" value={paymentRows.filter(row=>row.status==="Pending").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Completed" value={paymentRows.filter(row=>row.status==="Completed").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Failed" value={paymentRows.filter(row=>row.status==="Failed").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/></div><div className="admin-card p-4"><div className="flex items-start gap-2"><AlertCircle size={18} className="mt-0.5 text-[#756B63]"/><div><h2 className="font-semibold text-[#34312E]">Payment alerts</h2><p className="mt-1 text-sm text-[#77736D]">Review outstanding ambassador commissions and manufacturer payouts separately. Failed payments remain visible for follow-up and must not be treated as completed.</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>Ambassador payments due: <strong>{paymentRows.filter(row=>row.type.startsWith("Ambassador")&&row.status==="Pending").length}</strong></span><span>Manufacturer payouts due: <strong>{paymentRows.filter(row=>row.type.startsWith("Manufacturer")&&row.status==="Pending").length}</strong></span><span>Failed payments: <strong>{paymentRows.filter(row=>row.status==="Failed").length}</strong></span></div></div></div></div></>}
    {module==="histories" && <div className="admin-card p-4"><div className="mb-3 flex items-center gap-2"><History size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Choose a history section</h2></div><div className="flex flex-wrap gap-2">{Object.keys(histories).map(tab=><button key={tab} onClick={()=>{setHistoryTab(tab);setFilter("All");setQuery("");}} className={`rounded-lg border px-3 py-2 text-xs font-medium ${historyTab===tab?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}>{tab} History</button>)}</div><p className="mt-3 text-xs text-[#77736D]">Each category has its own history. Records are read-only and retain the actor, portal, timestamp, related ID and change details.</p></div>}

    {module==="ambassadors" && <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={()=>{setCreatedCredentials(null);setNewAmbassador({name:"",email:"",phone:""});setShowAddAmbassador(true);}} className="inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white"><UserPlus size={14}/> Add ambassador</button><p className="text-xs text-[#77736D]">Use Remove on an account row to disable access while preserving its referral and payment history.</p></div>}
    {module==="manufacturers" && <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={()=>{setManufacturerCredentials(null);setNewManufacturer({name:"",email:"",phone:""});setShowAddManufacturer(true);}} className="inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white"><UserPlus size={14}/> Add manufacturer</button><p className="text-xs text-[#77736D]">Remove access to disable sign-in without deleting linked records.</p></div>}

    {module==="payments" && <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex flex-wrap gap-2"><button onClick={()=>{setPaymentParty("Ambassadors");setPaymentStatus("All");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-sm font-medium ${paymentParty==="Ambassadors"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Ambassador Payments ({paymentRows.filter(row=>row.type.startsWith("Ambassador")).length})</button><button onClick={()=>{setPaymentParty("Manufacturers");setPaymentStatus("All");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-sm font-medium ${paymentParty==="Manufacturers"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Manufacturer Payments ({paymentRows.filter(row=>row.type.startsWith("Manufacturer")).length})</button></div><div className="flex flex-wrap gap-2">{(["All","Pending","Completed","Failed"] as const).map(status=><button key={status} onClick={()=>{setPaymentStatus(status);setFilter("All");}} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${paymentStatus===status?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{status==="Pending"?"Needs payment":status}</button>)}</div></div>}
{showAddManufacturer && module==="manufacturers" && <div className="fixed inset-0 z-[100] grid place-items-center bg-[#292725]/40 p-4" onClick={()=>setShowAddManufacturer(false)}><div role="dialog" aria-modal="true" aria-labelledby="add-manufacturer-title" className="w-full max-w-lg rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-2xl" onClick={event=>event.stopPropagation()}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#8B8178]">Production partners</p><h2 id="add-manufacturer-title" className="mt-1 text-xl font-semibold text-[#34312E]">Add a Manufacturer</h2><p className="mt-1 text-sm text-[#77736D]">Create a portal account for an authorized production partner.</p></div><button type="button" onClick={()=>setShowAddManufacturer(false)} aria-label="Close" className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={17}/></button></div>{manufacturerCredentials ? <div className="mt-5 space-y-3"><div className="rounded-xl border border-[#DCD6CF] bg-[#F7F6F3] p-4"><p className="text-sm font-semibold text-[#34312E]">Manufacturer account created</p><p className="mt-2 text-xs text-[#77736D]">Share these credentials securely. The temporary password is shown only here.</p><div className="mt-3 grid gap-2 text-sm"><p><span className="text-[#77736D]">Business:</span> <strong>{manufacturerCredentials.name}</strong></p><p><span className="text-[#77736D]">Email:</span> <strong>{manufacturerCredentials.email}</strong></p><p><span className="text-[#77736D]">Temporary password:</span> <strong className="select-all">{manufacturerCredentials.password}</strong></p></div></div><button type="button" onClick={()=>{setShowAddManufacturer(false);setManufacturerCredentials(null);}} className="w-full rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white">Done</button></div> : <form className="mt-5 space-y-4" onSubmit={event=>{event.preventDefault();const result=createManufacturerAccount(newManufacturer);if(!result.ok){setNotice(result.error||"Manufacturer account could not be created.");return;}setManufacturerCredentials({name:result.account!.name,email:result.account!.email,password:result.temporaryPassword!});setNotice("Manufacturer account created. It can now sign in to the Manufacturer Portal.");refreshRecords();}}><label className="block"><span className="text-xs font-semibold text-[#45413D]">Business / manufacturer name *</span><input required minLength={2} value={newManufacturer.name} onChange={event=>setNewManufacturer(current=>({...current,name:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="Manufacturer or studio name"/></label><label className="block"><span className="text-xs font-semibold text-[#45413D]">Work email *</span><input required type="email" value={newManufacturer.email} onChange={event=>setNewManufacturer(current=>({...current,email:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="name@company.com"/></label><label className="block"><span className="text-xs font-semibold text-[#45413D]">Phone number</span><input type="tel" value={newManufacturer.phone} onChange={event=>setNewManufacturer(current=>({...current,phone:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="Optional"/></label><div className="flex justify-end gap-2 pt-2"><button type="button" onClick={()=>setShowAddManufacturer(false)} className="rounded-lg border border-[#E6E2DC] px-4 py-2.5 text-sm text-[#625A53]">Cancel</button><button type="submit" className="rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white">Create account</button></div></form>}</div></div>}
{showAddAmbassador && module==="ambassadors" && <div className="fixed inset-0 z-[100] grid place-items-center bg-[#292725]/40 p-4" onClick={()=>setShowAddAmbassador(false)}><div role="dialog" aria-modal="true" aria-labelledby="add-ambassador-title" className="w-full max-w-lg rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-2xl" onClick={event=>event.stopPropagation()}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#8B8178]">Partner accounts</p><h2 id="add-ambassador-title" className="mt-1 text-xl font-semibold text-[#34312E]">Add an Ambassador</h2><p className="mt-1 text-sm text-[#77736D]">Create an active account with a unique referral code.</p></div><button type="button" onClick={()=>setShowAddAmbassador(false)} aria-label="Close" className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={17}/></button></div>{createdCredentials ? <div className="mt-5 space-y-3"><div className="rounded-xl border border-[#DCD6CF] bg-[#F7F6F3] p-4"><p className="text-sm font-semibold text-[#34312E]">Ambassador account created</p><p className="mt-2 text-xs text-[#77736D]">Share these sign-in details securely with the new Ambassador. The temporary password is shown only here.</p><div className="mt-3 grid gap-2 text-sm"><p><span className="text-[#77736D]">Name:</span> <strong>{createdCredentials.name}</strong></p><p><span className="text-[#77736D]">Email:</span> <strong>{createdCredentials.email}</strong></p><p><span className="text-[#77736D]">Referral code:</span> <strong>{createdCredentials.referralCode}</strong></p><p><span className="text-[#77736D]">Temporary password:</span> <strong className="select-all">{createdCredentials.password}</strong></p></div></div><button type="button" onClick={()=>{setShowAddAmbassador(false);setCreatedCredentials(null);}} className="w-full rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white">Done</button></div> : <form className="mt-5 space-y-4" onSubmit={event=>{event.preventDefault();const result=createAdminAmbassadorAccount(newAmbassador);if(!result.ok){setNotice(result.error||"Ambassador account could not be created.");return;}setCreatedCredentials({name:result.account!.name,email:result.account!.email,referralCode:result.account!.referralCode,password:result.temporaryPassword!});setNotice("Ambassador account created and shared with the Ambassador Portal.");refreshRecords();}}><label className="block"><span className="text-xs font-semibold text-[#45413D]">Full name *</span><input required minLength={2} value={newAmbassador.name} onChange={event=>setNewAmbassador(current=>({...current,name:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="Ambassador name"/></label><label className="block"><span className="text-xs font-semibold text-[#45413D]">Email address *</span><input required type="email" value={newAmbassador.email} onChange={event=>setNewAmbassador(current=>({...current,email:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="name@example.com"/></label><label className="block"><span className="text-xs font-semibold text-[#45413D]">Phone number</span><input type="tel" value={newAmbassador.phone} onChange={event=>setNewAmbassador(current=>({...current,phone:event.target.value}))} className="mt-1.5 w-full rounded-lg border border-[#E6E2DC] px-3 py-2.5 text-sm outline-none focus:border-[#B9AFA5]" placeholder="Optional"/></label><div className="flex justify-end gap-2 pt-2"><button type="button" onClick={()=>setShowAddAmbassador(false)} className="rounded-lg border border-[#E6E2DC] px-4 py-2.5 text-sm text-[#625A53]">Cancel</button><button type="submit" className="rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white">Create account</button></div></form>}</div></div>}
    <section className="admin-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[#E6E2DC] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold text-[#34312E]">{module==="histories"?historyTab+" history":module==="products"?"Shared product catalogue":module==="stock"?"Product and variant stock":module==="orders"?"All customer orders":module==="customers"?"Registered customers":module==="ambassadors"?"Ambassador accounts and applications":module==="manufacturers"?"Manufacturer accounts and applications":"Payment records"}</h2><p className="mt-1 text-xs text-[#77736D]">{filtered.length} records shown · </p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records..." className="w-full rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B9AFA5] sm:w-56"/></label>
          <label className="relative"><Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="w-full appearance-none rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-8 text-xs text-[#625A53] outline-none focus:border-[#B9AFA5] sm:w-40"><option value="All">All records</option>{Array.from(new Set(module==="orders"?rows.flatMap(r=>[r.payment,r.status]):rows.flatMap(r=>Object.values(r)))).filter(v=>["Active","Inactive","Pending application","Available","Low stock","Out of stock","Completed","Pending","Failed","Paid","In production","Quality check","Dispatched","Rejected","Customer","Ambassador","Manufacturer","Admin","System","Order Placed","Order Confirmed","Manufacturer Processing","Production","Packaging","Dispatch","Delivery","Delivered","Cancelled","Confirmed","Refunded"].includes(v)).map(v=><option key={v} value={v}>{v}</option>)}</select><ChevronDown size={13} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#99938B]"/></label>
        </div>
      </div>
      <div className="overflow-x-auto"><table className={`w-full ${module==="orders"?"min-w-[760px]":"min-w-[760px]"} border-collapse text-left`}><thead><tr className="bg-[#FAF9F7]">{columns.map(col=><th key={col} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#99938B]">{col==="id"?"ID":col==="productName"?"Product":col==="orderNumber"?"Order ID":col==="customer"?"Customer":col==="customerId"?"Customer ID":col.replace(/([A-Z])/g," $1")}</th>)}{module!=="orders"&&<th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#99938B]">Action</th>}</tr></thead><tbody className="divide-y divide-[#EEEAE5]">{filtered.map((row,i)=><tr key={row.id||i} onClick={module==="orders"?()=>router.push(`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="customers"?()=>router.push(`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="ambassadors"?()=>router.push(`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="manufacturers"?()=>router.push(`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):undefined} onKeyDown={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();router.push(module==="orders"?`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:module==="customers"?`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:module==="ambassadors"?`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`);}}:undefined} tabIndex={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?0:undefined} role={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?"link":undefined} aria-label={module==="orders"?`View details for order ${row.id}`:module==="customers"?`View profile for ${row.name}`:module==="ambassadors"?`View ambassador profile for ${row.name}`:module==="manufacturers"?`View manufacturer profile for ${row.name}`:undefined} className={`hover:bg-[#FCFBFA] ${module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?"cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#B8A99A]":""}`}>{columns.map((col,colIndex)=><td key={col} className="max-w-[230px] px-4 py-3 text-sm text-[#625A53]">{module==="orders"&&col==="productName"?<div className="flex min-w-[190px] items-center gap-3"><div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#E6E2DC] bg-[#F7F6F3]">{row.productImage?<img src={row.productImage} alt={row.productName} className="h-full w-full object-cover"/>:null}</div><span className="line-clamp-2 font-medium text-[#45413D]">{row.productName || "Product"}</span></div>:module==="orders"&&col==="orderNumber"?<span className="font-semibold text-[#45413D]">{row.orderNumber}</span>:module==="orders"&&col==="customer"?<span className="font-medium text-[#45413D]">{row.customer}</span>:col==="status"||col==="payment"?<Pill value={row[col]}/>:col==="id"&&(module==="products"||module==="stock"&&stockTab==="overview")?<div className="flex items-center gap-3"><ProductThumbnail row={row}/><span className="font-semibold text-[#45413D]">{row[col]}</span></div>:<span className={col==="id"?"font-semibold text-[#45413D]":""}>{row[col]}</span>}</td>)}{module!=="orders"&&<td className="px-4 py-3" onClick={(event)=>event.stopPropagation()}>{module==="orders"?null:module==="customers"?<div className="flex items-center gap-2"><button onClick={()=>router.push(`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View</button>{actionButton(row)}</div>:module==="ambassadors"?<div className="flex items-center gap-2"><button onClick={()=>router.push(`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View</button>{actionButton(row)}</div>:module==="manufacturers"?<div className="flex items-center gap-2"><button onClick={()=>router.push(`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View profile</button>{actionButton(row)}</div>:module==="histories"||module==="products"||module==="stock"?<button onClick={()=>setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> Details</button>:actionButton(row)}</td>}</tr>)}{filtered.length===0&&<tr><td colSpan={columns.length+(module==="orders"?0:1)} className="px-4 py-10 text-center text-sm text-[#99938B]">No matching records found.</td></tr>}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-[#E6E2DC] px-4 py-3 text-[11px] text-[#99938B]"><span>Showing {filtered.length} of {rows.length} records</span><span>Operational records</span></div>
    </section>

    
    {module==="orders" && <section className="admin-card p-5"><h3 className="font-semibold text-[#34312E]">Order lifecycle</h3><div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#77736D]">{ORDER_STAGES.map((s,i)=><span key={s} className="flex items-center gap-2"><span className="rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-2.5 py-2">{s}</span>{i!==7&&<span>→</span>}</span>)}</div><p className="mt-3 text-xs text-[#99938B]">Use the three-dot action menu to advance to a later stage or revert to a previously completed stage. Reverts require a reason. Stage changes update the customer order record immediately. Reverts require a reason and are written to the shared activity history.</p></section>}
    {module==="payments" && <p className="rounded-xl border border-[#E6E2DC] bg-white p-4 text-xs leading-5 text-[#77736D]">This preview does not process or verify real payments. Do not mark a transaction as paid, issue a refund or process a payout here. Those actions require the payment provider and confirmed business rules.</p>}
    {module==="payments" && <section className="admin-card p-5"><div className="flex items-start gap-2"><AlertCircle size={17} className="mt-0.5 text-[#8B8178]"/><div><h3 className="font-semibold text-[#34312E]">Payment safety</h3><p className="mt-1 text-xs leading-5 text-[#77736D]">A payout can only be marked complete after the payment provider confirms the transaction.</p></div></div></section>}
    {module==="histories" && <p className="text-xs text-[#99938B]">History records are immutable in the live system. This view shows recorded customer, ambassador, manufacturer, stock and order actions. Existing customer and order records are retained; activity entries are append-only in this browser preview.</p>}

    {selected && <div className="fixed inset-0 z-[80] grid place-items-center bg-[#292725]/35 p-4" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-xl" onClick={e=>e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wider text-[#99938B]">Record details</p><h3 className="mt-1 text-lg font-semibold text-[#34312E]">{selected.name||selected.customer||selected.activity||selected.id}</h3></div><button onClick={()=>setSelected(null)} className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={18}/></button></div>{module==="orders"&&<div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Customer details</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.customer}</p><p className="mt-1 text-xs text-[#625A53]">{selected.customerEmail}</p><p className="mt-1 text-xs text-[#625A53]">{selected.customerPhone}</p></div>
        <div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Order summary</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.item}</p><p className="mt-1 text-xs text-[#625A53]">Order date: {selected.orderDate}</p><p className="mt-1 text-xs text-[#625A53]">Order ID: {selected.id}</p></div>
      </div>
      <div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Pricing &amp; payment</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span className="text-[#77736D]">Subtotal</span><strong className="text-right text-[#45413D]">{selected.subtotal}</strong><span className="text-[#77736D]">Tax</span><strong className="text-right text-[#45413D]">{selected.tax}</strong><span className="text-[#77736D]">Total amount</span><strong className="text-right text-[#34312E]">{selected.amount}</strong><span className="text-[#77736D]">Payment method</span><strong className="text-right text-[#45413D]">{selected.paymentMethod}</strong><span className="text-[#77736D]">Payment status</span><span className="text-right"><Pill value={selected.payment}/></span></div></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Fulfilment</p><p className="mt-2 text-xs text-[#77736D]">Assigned manufacturer</p><p className="mt-1 text-sm font-semibold text-[#45413D]">{selected.manufacturer}</p><p className="mt-3 text-xs text-[#77736D]">Order status</p><div className="mt-1"><Pill value={selected.status}/></div></div><div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Expected date</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.expected}</p><p className="mt-1 text-[11px] text-[#99938B]">Expected fulfilment date</p></div></div>
      <div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Delivery address</p><p className="mt-2 text-xs leading-5 text-[#625A53]">{selected.deliveryAddress}</p></div>
    </div>}
    {(module==="products"||module==="stock")&&<div className="mt-4 flex items-center gap-4 rounded-xl border border-[#EEEAE5] bg-[#FAF9F7] p-3"><img src={productImageFor({...selected,name:selected.name||selected.product||"Product"})} alt={selected.name||selected.product||"Product"} className="h-28 w-28 shrink-0 rounded-lg border border-[#E6E2DC] bg-white object-cover"/><div><p className="text-sm font-semibold text-[#34312E]">{selected.name||selected.product||"Product"}</p><p className="mt-1 text-xs text-[#77736D]">{selected.variant||"Product image"}</p><p className="mt-2 text-[11px] text-[#99938B]">Catalogue product image</p></div></div>}<div className="mt-4 divide-y divide-[#EEEAE5]">{Object.entries(selected).map(([k,v])=><div key={k} className="flex justify-between gap-4 py-2.5 text-xs"><span className="capitalize text-[#99938B]">{k.replace(/([A-Z])/g," $1")}</span><span className="max-w-[65%] text-right font-medium text-[#45413D]">{v}</span></div>)}</div><p className="mt-4 rounded-lg bg-[#F7F6F3] p-3 text-[11px] leading-5 text-[#77736D]">Customer, payment and audit details will be displayed from shared records when available.</p></div></div>}
  </div>;
}
