"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ElementType } from "react";
import { AdminCataloguePage } from "@/components/admin/AdminCataloguePage";
import { AdminStockPage } from "@/components/admin/AdminStockPage";
import {
  Search, Filter, Eye, X, UserPlus, UserRound, Package,
  ShoppingBag, Users, Store, CreditCard, History, ChevronDown,
  ShieldCheck, AlertCircle, MoreHorizontal
} from "lucide-react";

type ModuleKey = "products" | "stock" | "orders" | "customers" | "ambassadors" | "manufacturers" | "payments" | "histories";
type Row = Record<string, string>;
const products: Row[] = [
  { id:"PRD-001", name:"Photo Frame", variant:"12 × 8", price:"₹399", stock:"48", status:"Available", updated:"Today, 9:20 AM" },
  { id:"PRD-002", name:"Photo Frame", variant:"12 × 18", price:"₹599", stock:"7", status:"Low stock", updated:"Today, 8:40 AM" },
  { id:"PRD-003", name:"Photo Album", variant:"A4 · 100 photos", price:"₹2,399", stock:"32", status:"Available", updated:"Yesterday" },
  { id:"PRD-004", name:"Photo Album", variant:"A3 Premium · 150 photos", price:"₹3,699", stock:"0", status:"Out of stock", updated:"Yesterday" },
  { id:"PRD-005", name:"Calendar", variant:"3-page", price:"₹349", stock:"18", status:"Available", updated:"Dec 10" },
  { id:"PRD-006", name:"Polaroids", variant:"Pack of 10", price:"₹99", stock:"5", status:"Low stock", updated:"Dec 10" },
  { id:"PRD-007", name:"Journey Book", variant:"Standard", price:"Contact", stock:"12", status:"Available", updated:"Dec 9" },
  { id:"COMBO-001", name:"Family Collection", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-002", name:"Dad's Little Princess", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-003", name:"Mom's Little Prince", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-004", name:"Memory Starter", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-005", name:"Friends Forever", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-006", name:"Teacher's Memories", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-007", name:"Timeless Memories", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-008", name:"Department Chronicles", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-009", name:"Signature Collection", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
  { id:"COMBO-010", name:"My Gang", variant:"Themed Studio Edition", price:"Catalogue price", stock:"—", status:"Catalogue item", updated:"Shared catalogue" },
];
const productImageFor = (row: Row) => {
  const name = row.name.toLowerCase();
  if (name.includes("frame")) return "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=96&h=96&fit=crop";
  if (name.includes("album")) return "https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=96&h=96&fit=crop";
  if (name.includes("calendar")) return "https://images.unsplash.com/photo-1506784983877-45594efa4cbe?w=96&h=96&fit=crop";
  if (name.includes("polaroid")) return "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=96&h=96&fit=crop";
  if (name.includes("journey")) return "https://images.unsplash.com/photo-1517842645767-c639042777db?w=96&h=96&fit=crop";
  return "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=96&h=96&fit=crop";
};

function ProductThumbnail({ row }: { row: Row }) {
  return <img src={productImageFor(row)} alt={row.name} loading="lazy" className="h-10 w-10 shrink-0 rounded-lg border border-[#E6E2DC] object-cover bg-[#F7F6F3]" />;
}

const ordersSeed: Row[] = [
  { id:"ORD-2048", customer:"Ananya R.", customerEmail:"ananya.r@example.com", customerPhone:"+91 98765 43210", deliveryAddress:"12, Fairlands, Salem, Tamil Nadu - 636016", orderDate:"Dec 11, 2026", item:"Family Collection", productType:"Combo", productVariant:"Selected combo option not recorded", quantity:"1", unitPrice:"₹2,499", productImage:"/images/catalogue/family_memories_premium.jpg", amount:"₹2,799", subtotal:"₹2,499", tax:"₹300", payment:"Paid", paymentMethod:"UPI", status:"Order placed", manufacturer:"Studio North", expected:"Dec 16, 2026" },
  { id:"ORD-2047", customer:"Rahul P.", customerEmail:"rahul.p@example.com", customerPhone:"+91 98765 43211", deliveryAddress:"24, Main Road, Namakkal, Tamil Nadu - 637001", orderDate:"Dec 9, 2026", item:"Photo Album", productType:"Product", productVariant:"A4 · 100 photos", quantity:"1", unitPrice:"₹2,142", productImage:"/images/catalogue/photo_album_a4.jpg", amount:"₹2,399", subtotal:"₹2,142", tax:"₹257", payment:"Paid", paymentMethod:"Card", status:"In production", manufacturer:"Print House", expected:"Dec 14, 2026" },
  { id:"ORD-2046", customer:"Divya K.", customerEmail:"divya.k@example.com", customerPhone:"+91 98765 43212", deliveryAddress:"8, Perundurai Road, Erode, Tamil Nadu - 638011", orderDate:"Dec 10, 2026", item:"Photo Frame", productType:"Product", productVariant:"12 × 8", quantity:"1", unitPrice:"₹356", productImage:"/images/catalogue/photo_frame_12x8.jpg", amount:"₹399", subtotal:"₹356", tax:"₹43", payment:"Pending", paymentMethod:"UPI", status:"Order confirmed", manufacturer:"Studio North", expected:"Dec 15, 2026" },
  { id:"ORD-2045", customer:"Karthik S.", customerEmail:"karthik.s@example.com", customerPhone:"+91 98765 43213", deliveryAddress:"17, College Road, Tiruchengode, Tamil Nadu - 637211", orderDate:"Dec 8, 2026", item:"My Gang Combo", productType:"Combo", productVariant:"Combo option not recorded", quantity:"1", unitPrice:"₹669", productImage:"/images/catalogue/mygang_c3.jpg", amount:"₹749", subtotal:"₹669", tax:"₹80", payment:"Paid", paymentMethod:"UPI", status:"Quality check", manufacturer:"Memories Lab", expected:"Dec 13, 2026" },
  { id:"ORD-2044", customer:"Meera V.", customerEmail:"meera.v@example.com", customerPhone:"+91 98765 43214", deliveryAddress:"5, Bazaar Street, Tiruchengode, Tamil Nadu - 637211", orderDate:"Dec 7, 2026", item:"Calendar", productType:"Product", productVariant:"6-page", quantity:"1", unitPrice:"₹580", productImage:"/images/catalogue/calendar_6page.jpg", amount:"₹649", subtotal:"₹580", tax:"₹69", payment:"Failed", paymentMethod:"Card", status:"Delayed", manufacturer:"Print House", expected:"Dec 11, 2026" },
  { id:"ORD-2043", customer:"Arjun M.", customerEmail:"arjun.m@example.com", customerPhone:"+91 98765 43215", deliveryAddress:"31, Anna Nagar, Salem, Tamil Nadu - 636007", orderDate:"Dec 6, 2026", item:"Polaroids", productType:"Product", productVariant:"Pack of 10", quantity:"1", unitPrice:"₹88", productImage:"/images/catalogue/polaroids.jpg", amount:"₹99", subtotal:"₹88", tax:"₹11", payment:"Paid", paymentMethod:"UPI", status:"Dispatched", manufacturer:"Memories Lab", expected:"Dec 12, 2026" },
];
const customers: Row[] = [
  { id:"CUS-1024", name:"Ananya R.", email:"ananya.r@example.com", phone:"+91 98765 43210", joined:"Dec 10, 2026", orders:"8", spent:"₹12,450", status:"Active", deliveryAddress:"Salem, Tamil Nadu", paymentHistory:"7 paid · 1 pending", cancelledOrders:"0", refunds:"₹0" },
  { id:"CUS-1023", name:"Rahul P.", email:"rahul.p@example.com", phone:"+91 98765 43211", joined:"Dec 9, 2026", orders:"5", spent:"₹8,250", status:"Active", deliveryAddress:"Namakkal, Tamil Nadu", paymentHistory:"5 paid", cancelledOrders:"1", refunds:"₹399" },
  { id:"CUS-1022", name:"Divya K.", email:"divya.k@example.com", phone:"+91 98765 43212", joined:"Dec 7, 2026", orders:"2", spent:"₹1,048", status:"Active", deliveryAddress:"Erode, Tamil Nadu", paymentHistory:"2 paid", cancelledOrders:"0", refunds:"₹0" },
  { id:"CUS-1021", name:"Meera V.", email:"meera.v@example.com", phone:"+91 98765 43213", joined:"Dec 4, 2026", orders:"0", spent:"₹0", status:"Inactive", deliveryAddress:"Tiruchengode, Tamil Nadu", paymentHistory:"No payments", cancelledOrders:"0", refunds:"₹0" },
];
const ambassadorsSeed: Row[] = [
  { id:"AMB-014", name:"Karthik S.", email:"karthik@example.com", phone:"+91 98765 10001", joined:"Nov 12, 2026", referrals:"38", earnings:"₹7,600", status:"Active" },
  { id:"AMB-015", name:"Ananya M.", email:"ananya.m@example.com", phone:"+91 98765 10002", joined:"Nov 18, 2026", referrals:"31", earnings:"₹6,200", status:"Active" },
  { id:"AMB-016", name:"Rahul D.", email:"rahul.d@example.com", phone:"+91 98765 10003", joined:"Dec 2, 2026", referrals:"0", earnings:"₹0", status:"Pending application" },
  { id:"AMB-017", name:"Divya R.", email:"divya.r@example.com", phone:"+91 98765 10004", joined:"Dec 5, 2026", referrals:"12", earnings:"₹2,400", status:"Inactive" },
];
const manufacturersSeed: Row[] = [
  { id:"MFR-008", name:"Studio North", email:"north@example.com", phone:"+91 98765 20001", joined:"Oct 12, 2026", activeOrders:"12", completed:"84", status:"Active" },
  { id:"MFR-009", name:"Print House", email:"print@example.com", phone:"+91 98765 20002", joined:"Oct 20, 2026", activeOrders:"8", completed:"62", status:"Active" },
  { id:"MFR-010", name:"Memories Lab", email:"memories@example.com", phone:"+91 98765 20003", joined:"Dec 3, 2026", activeOrders:"0", completed:"0", status:"Pending application" },
  { id:"MFR-011", name:"Pixel Works", email:"pixel@example.com", phone:"+91 98765 20004", joined:"Sep 9, 2026", activeOrders:"3", completed:"47", status:"Inactive" },
];
const stockHistory: Row[] = [
  { id:"STK-LOG-024", product:"Photo Frame", variant:"12 × 8", previous:"24 units", updated:"48 units", change:"+24 units", actor:"Studio North", time:"Dec 11, 2026 · 9:20 AM", reason:"New stock received" },
  { id:"STK-LOG-023", product:"Photo Album", variant:"A3 Premium · 150 photos", previous:"5 units", updated:"0 units", change:"−5 units", actor:"Print House", time:"Dec 10, 2026 · 4:15 PM", reason:"Orders fulfilled" },
  { id:"STK-LOG-022", product:"Polaroids", variant:"Pack of 10", previous:"0 units", updated:"10 units", change:"+10 units", actor:"Memories Lab", time:"Dec 9, 2026 · 1:05 PM", reason:"Restocked" },
];
const paymentsSeed: Row[] = [
  { id:"PAY-089", recipient:"Studio North", type:"Manufacturer payout", amount:"₹18,500", date:"Dec 10, 2026", reference:"TXN-982104", status:"Completed" },
  { id:"PAY-090", recipient:"Karthik S.", type:"Ambassador commission", amount:"₹2,400", date:"Dec 11, 2026", reference:"—", status:"Pending" },
  { id:"PAY-091", recipient:"Print House", type:"Manufacturer payout", amount:"₹12,800", date:"Dec 11, 2026", reference:"—", status:"Pending" },
  { id:"PAY-092", recipient:"Ananya M.", type:"Ambassador commission", amount:"₹1,850", date:"Dec 9, 2026", reference:"TXN-981773", status:"Completed" },
  { id:"PAY-093", recipient:"Memories Lab", type:"Manufacturer payout", amount:"₹4,200", date:"Dec 8, 2026", reference:"TXN-981520", status:"Failed" },
];
const histories: Record<string, Row[]> = {
  Customers: [
    { id:"CUS-LOG-021", activity:"Customer registered", actor:"Ananya R.", portal:"Customer", related:"CUS-1024", time:"Dec 10 · 9:20 AM", change:"New account created" },
    { id:"CUS-LOG-020", activity:"Order placed", actor:"Rahul P.", portal:"Customer", related:"ORD-2047", time:"Dec 9 · 2:15 PM", change:"New order submitted" },
  ],
  Ambassadors: [
    { id:"AMB-LOG-018", activity:"Application submitted", actor:"Rahul D.", portal:"Ambassador", related:"AMB-016", time:"Dec 11 · 10:10 AM", change:"Application received" },
    { id:"AMB-LOG-017", activity:"Commission earned", actor:"Karthik S.", portal:"Ambassador", related:"PAY-090", time:"Dec 10 · 5:45 PM", change:"₹2,400 commission" },
  ],
  Manufacturers: [
    { id:"MFR-LOG-014", activity:"Production stage updated", actor:"Studio North", portal:"Manufacturer", related:"ORD-2048", time:"Dec 11 · 9:40 AM", change:"Order confirmed → Production" },
    { id:"MFR-LOG-013", activity:"Stock added", actor:"Print House", portal:"Manufacturer", related:"PRD-001", time:"Dec 10 · 4:20 PM", change:"24 → 48 units" },
  ],
  Orders: [
    { id:"ORD-LOG-032", activity:"Quality check started", actor:"Memories Lab", portal:"Manufacturer", related:"ORD-2045", time:"Dec 11 · 11:05 AM", change:"Production completed → Quality check" },
    { id:"ORD-LOG-031", activity:"Order created", actor:"Ananya R.", portal:"Customer", related:"ORD-2048", time:"Dec 11 · 8:55 AM", change:"Order placed" },
  ],
  Payments: [
    { id:"PAY-LOG-014", activity:"Payment completed", actor:"Admin", portal:"Admin", related:"PAY-089", time:"Dec 10 · 3:25 PM", change:"₹18,500 · TXN-982104" },
    { id:"PAY-LOG-013", activity:"Payment failed", actor:"Payment provider", portal:"System", related:"PAY-093", time:"Dec 8 · 1:12 PM", change:"₹4,200 · provider declined" },
  ],
  Admin: [
    { id:"ADM-LOG-006", activity:"Manufacturer deactivated", actor:"Admin", portal:"Admin", related:"MFR-011", time:"Dec 10 · 12:30 PM", change:"Active → Inactive · compliance review" },
    { id:"ADM-LOG-005", activity:"Ambassador approved", actor:"Admin", portal:"Admin", related:"AMB-015", time:"Dec 8 · 10:00 AM", change:"Pending → Active" },
  ],
};
const config: Record<ModuleKey, { title:string; eyebrow:string; description:string; icon:ElementType }> = {
  products:{title:"Products & Combos",eyebrow:"Catalogue",description:"A read-only view of the shared catalogue, product variants, official prices and stock visibility.",icon:Package},
  stock:{title:"Stock Management",eyebrow:"Inventory",description:"Monitor stock quantities and stock history across every product and variant. Admin access is read-only.",icon:Package},
  orders:{title:"Orders Management",eyebrow:"Fulfilment",description:"Monitor the complete order lifecycle, identify delays and review order history.",icon:ShoppingBag},
  customers:{title:"Customer Management",eyebrow:"Accounts",description:"View customer profiles, account information, order history and payment history. Customer accounts are not editable here.",icon:Users},
  ambassadors:{title:"Ambassador Management",eyebrow:"Partners",description:"Review applications, manage ambassador access and inspect referral and commission performance.",icon:UserRound},
  manufacturers:{title:"Manufacturer Management",eyebrow:"Production partners",description:"Review applications, manage manufacturer access and inspect production activity.",icon:Store},
  payments:{title:"Payments Management",eyebrow:"Finance",description:"Track manufacturer payouts and ambassador commissions, including payment references and statuses.",icon:CreditCard},
  histories:{title:"History Management",eyebrow:"Audit trail",description:"Browse separate history sections for customers, ambassadors, manufacturers, orders, payments and Admin actions.",icon:History},
};

function Pill({value}:{value:string}) {
  const neutral = ["Active","Available","Completed","Paid","Dispatched","Delivered"].includes(value);
  const warning = ["Pending","Pending application","Low stock","In production","Order placed","Order confirmed","Quality check","Delayed"].includes(value);
  const danger = ["Inactive","Failed","Out of stock","Cancelled","Rejected"].includes(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${neutral?"border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]":warning?"border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]":danger?"border-[#E9DAD6] bg-[#F8F0EE] text-[#8B625B]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{value}</span>;
}
function Stat({label,value}:{label:string;value:string}) { return <div className="admin-card p-4"><p className="text-xs text-[#77736D]">{label}</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{value}</p></div>; }

const ORDER_STAGES = ["Order placed","Order confirmed","In production","Production completed","Quality check","Ready for dispatch","Dispatched","Completed"];
const stageIndexFor = (status: string) => {
  if (status === "Delayed") return ORDER_STAGES.indexOf("In production");
  return ORDER_STAGES.indexOf(status);
};

function OrderStageActions({ row, open, onToggle, onClose, onChange }: { row: Row; open: boolean; onToggle: () => void; onClose: () => void; onChange: (stage: string, mode: "advance" | "revert", reason?: string) => void }) {
  const [mode,setMode] = useState<"advance"|"revert"|null>(null);
  const [target,setTarget] = useState("");
  const [reason,setReason] = useState("");
  useEffect(() => { if (!open) { setMode(null); setTarget(""); setReason(""); } }, [open]);
  const currentIndex = stageIndexFor(row.status);
  const available = mode === "advance"
    ? ORDER_STAGES.slice(Math.max(0,currentIndex+1))
    : mode === "revert"
      ? ORDER_STAGES.slice(0,Math.max(0,currentIndex))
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
  return <AdminModuleContent module={module} />;
}

function AdminModuleContent({ module }: { module: ModuleKey }) {
  const router = useRouter();
  const meta = config[module];
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("All");
  const [orderRows,setOrderRows] = useState(ordersSeed);
  const [ambassadorRows,setAmbassadorRows] = useState(ambassadorsSeed);
  const [manufacturerRows,setManufacturerRows] = useState(manufacturersSeed);
  const [paymentRows,setPaymentRows] = useState(paymentsSeed);
  const [paymentParty,setPaymentParty] = useState<"Ambassadors"|"Manufacturers">("Ambassadors");
  const [paymentStatus,setPaymentStatus] = useState<"All"|"Pending"|"Completed"|"Failed">("All");
  const [historyTab,setHistoryTab] = useState("Customers");
  const [stockTab,setStockTab] = useState<"overview"|"history">("overview");
  const stock = products;
  const [selected,setSelected] = useState<Row|null>(null);
  const [notice,setNotice] = useState("");
  const [openOrderMenuId,setOpenOrderMenuId] = useState<string|null>(null);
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
  const rows = module==="products" ? products : module==="stock" ? (stockTab==="history" ? stockHistory : stock) : module==="orders" ? orderRows : module==="customers" ? customers : module==="ambassadors" ? ambassadorRows : module==="manufacturers" ? manufacturerRows : module==="payments" ? paymentPartyRows.filter(row=>paymentStatus==="All"||row.status===paymentStatus) : histories[historyTab];
  const filtered = useMemo(()=>rows.filter(row=>Object.values(row).join(" ").toLowerCase().includes(query.toLowerCase()) && (filter==="All" || Object.values(row).includes(filter))),[rows,query,filter]);
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const updateStatus = (setter: (rows:Row[])=>void, list:Row[], id:string, status:string) => { setter(list.map(r=>r.id===id?{...r,status}:r)); setNotice(`Demo updated: ${id} is now ${status}. No live account or order was changed.`); };
  const approve = (list:Row[],setter:(rows:Row[])=>void,id:string,decision:"Active"|"Rejected")=>updateStatus(setter,list,id,decision);
  const actionButton = (row:Row) => {
    if(module==="orders") return <OrderStageActions row={row} open={openOrderMenuId===row.id} onToggle={()=>setOpenOrderMenuId(current=>current===row.id?null:row.id)} onClose={()=>setOpenOrderMenuId(null)} onChange={(stage,mode,reason)=>{setOrderRows(current=>current.map(order=>order.id===row.id?{...order,status:stage}:order));setNotice(`Demo only: ${row.id} ${mode==="advance"?"advanced":"reverted"} from ${row.status} to ${stage}.${reason?" Reason: "+reason:""} No live order or manufacturer record was changed.`);}}/>;
    if(module==="ambassadors" || module==="manufacturers") {
      const list=module==="ambassadors"?ambassadorRows:manufacturerRows; const setter=module==="ambassadors"?setAmbassadorRows:setManufacturerRows;
      if(row.status==="Pending application") return <div className="flex gap-1"><button onClick={()=>approve(list,setter,row.id,"Active")} className="rounded-lg bg-[#756B63] px-2.5 py-1.5 text-xs font-medium text-white">Approve</button><button onClick={()=>approve(list,setter,row.id,"Rejected")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">Reject</button></div>;
      return <button onClick={()=>updateStatus(setter,list,row.id,row.status==="Active"?"Inactive":"Active")} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">{row.status==="Active"?"Deactivate":"Activate"}</button>;
    }
    if(module==="payments" && row.status==="Pending") return <button onClick={()=>{setPaymentRows(paymentRows.map(r=>r.id===row.id?{...r,status:"Completed",reference:"DEMO-"+r.id}:r));setNotice("Demo only: payment status was changed locally. No money was transferred or provider transaction verified.");}} className="rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs">Simulate paid</button>;
    return <button onClick={()=>setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View</button>;
  };

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex items-start gap-3"><span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><meta.icon size={20}/></span><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">{meta.eyebrow}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{meta.title}</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">{meta.description}</p></div></div>
      <span className="w-fit rounded-full border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs text-[#77736D]">Demo data</span>
    </div>
    {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-[#DED7CF] bg-[#F5F2EE] p-3 text-xs leading-5 text-[#625A53]"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

    {module==="products" && <><div className="grid gap-3 sm:grid-cols-3"><Stat label="Catalogue products" value="28"/><Stat label="Product categories" value="5"/><Stat label="Themed Studio Editions" value="10"/></div><div className="admin-card p-4"><h2 className="font-semibold text-[#34312E]">Catalogue permissions</h2><p className="mt-1 text-sm text-[#77736D]">Admin can inspect products, variants, official prices and availability. Adding products, editing catalogue details, changing prices or changing availability is not permitted in this view.</p></div></>}
    {module==="stock" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total stock units" value="122"/><Stat label="Available variants" value="4"/><Stat label="Low-stock variants" value="2"/><Stat label="Out of stock" value="1"/></div><div className="admin-card p-4"><div className="flex items-start gap-2"><ShieldCheck size={18} className="mt-0.5 text-[#756B63]"/><div><h2 className="font-semibold text-[#34312E]">Read-only inventory monitoring</h2><p className="mt-1 text-sm text-[#77736D]">Manufacturers update stock using Add Stock and Remove Stock operations. Admin can inspect quantities and stock history but cannot change inventory. The same low-stock threshold applies to all variants.</p></div></div></div><div className="flex flex-wrap gap-2 border-b border-[#E6E2DC] pb-2"><button onClick={()=>{setStockTab("overview");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-xs font-medium ${stockTab==="overview"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}>Stock Overview</button><button onClick={()=>{setStockTab("history");setQuery("");setFilter("All");}} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium ${stockTab==="history"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}><History size={14}/> Stock History</button></div></>}
    {module==="orders" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total orders" value="2,048"/><Stat label="Pending" value="36"/><Stat label="In production" value="18"/><Stat label="Need attention" value="4"/></div>}
    {module==="customers" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Registered customers" value="1,284"/><Stat label="Active" value="1,196"/><Stat label="Inactive" value="88"/><Stat label="New this month" value="96"/></div>}
    {module==="ambassadors" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total ambassadors" value="42"/><Stat label="Active" value="31"/><Stat label="Pending applications" value="5"/><Stat label="Rejected applications" value="6"/></div>}
    {module==="manufacturers" && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total manufacturers" value="12"/><Stat label="Active" value="10"/><Stat label="Pending applications" value="1"/><Stat label="Inactive" value="1"/></div>}
    {module==="payments" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Total tracked payments" value={paymentRows.reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Needs payment" value={paymentRows.filter(row=>row.status==="Pending").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Completed" value={paymentRows.filter(row=>row.status==="Completed").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/><Stat label="Failed" value={paymentRows.filter(row=>row.status==="Failed").reduce((sum,row)=>sum+Number(row.amount.replace(/[^0-9.]/g,"")),0).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0})}/></div><div className="admin-card p-4"><div className="flex items-start gap-2"><AlertCircle size={18} className="mt-0.5 text-[#756B63]"/><div><h2 className="font-semibold text-[#34312E]">Payment alerts</h2><p className="mt-1 text-sm text-[#77736D]">Review outstanding ambassador commissions and manufacturer payouts separately. Failed payments remain visible for follow-up and must not be treated as completed.</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>Ambassador payments due: <strong>{paymentRows.filter(row=>row.type.startsWith("Ambassador")&&row.status==="Pending").length}</strong></span><span>Manufacturer payouts due: <strong>{paymentRows.filter(row=>row.type.startsWith("Manufacturer")&&row.status==="Pending").length}</strong></span><span>Failed payments: <strong>{paymentRows.filter(row=>row.status==="Failed").length}</strong></span></div></div></div></div></>}
    {module==="histories" && <div className="admin-card p-4"><div className="mb-3 flex items-center gap-2"><History size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Choose a history section</h2></div><div className="flex flex-wrap gap-2">{Object.keys(histories).map(tab=><button key={tab} onClick={()=>{setHistoryTab(tab);setFilter("All");setQuery("");}} className={`rounded-lg border px-3 py-2 text-xs font-medium ${historyTab===tab?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}>{tab} History</button>)}</div><p className="mt-3 text-xs text-[#77736D]">Each category has its own history. Records are read-only and retain the actor, portal, timestamp, related ID and change details.</p></div>}

    {module==="ambassadors" && <div className="flex flex-wrap gap-2"><button onClick={()=>setNotice("Demo: the Add Ambassador workflow would collect profile details and create an account after secure invitation setup.")} className="inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white"><UserPlus size={14}/> Add ambassador</button><button onClick={()=>setNotice("Demo: account removal defaults to deactivation so referrals, earnings and history remain preserved.")} className="rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs text-[#625A53]">Removal policy</button></div>}
    {module==="manufacturers" && <div className="flex flex-wrap gap-2"><button onClick={()=>setNotice("Demo: the Add Manufacturer workflow would collect business and contact details, then issue a secure account setup link.")} className="inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white"><UserPlus size={14}/> Add manufacturer</button><button onClick={()=>setNotice("Demo: deactivation blocks sign-in but preserves production, order, payment and activity history.")} className="rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs text-[#625A53]">Removal policy</button></div>}

    {module==="payments" && <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex flex-wrap gap-2"><button onClick={()=>{setPaymentParty("Ambassadors");setPaymentStatus("All");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-sm font-medium ${paymentParty==="Ambassadors"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Ambassador Payments ({paymentRows.filter(row=>row.type.startsWith("Ambassador")).length})</button><button onClick={()=>{setPaymentParty("Manufacturers");setPaymentStatus("All");setQuery("");setFilter("All");}} className={`rounded-lg border px-4 py-2 text-sm font-medium ${paymentParty==="Manufacturers"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Manufacturer Payments ({paymentRows.filter(row=>row.type.startsWith("Manufacturer")).length})</button></div><div className="flex flex-wrap gap-2">{(["All","Pending","Completed","Failed"] as const).map(status=><button key={status} onClick={()=>{setPaymentStatus(status);setFilter("All");}} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${paymentStatus===status?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{status==="Pending"?"Needs payment":status}</button>)}</div></div>}
    <section className="admin-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[#E6E2DC] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold text-[#34312E]">{module==="histories"?historyTab+" history":module==="products"?"Shared product catalogue":module==="stock"?"Product and variant stock":module==="orders"?"All customer orders":module==="customers"?"Registered customers":module==="ambassadors"?"Ambassador accounts and applications":module==="manufacturers"?"Manufacturer accounts and applications":"Payment records"}</h2><p className="mt-1 text-xs text-[#77736D]">{filtered.length} records shown · sample data</p></div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records..." className="w-full rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B9AFA5] sm:w-56"/></label>
          <label className="relative"><Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="w-full appearance-none rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-8 text-xs text-[#625A53] outline-none focus:border-[#B9AFA5] sm:w-40"><option value="All">All records</option>{Array.from(new Set(rows.flatMap(r=>Object.values(r)))).filter(v=>["Active","Inactive","Pending application","Available","Low stock","Out of stock","Completed","Pending","Failed","Paid","In production","Quality check","Dispatched","Rejected","Customer","Ambassador","Manufacturer","Admin","System"].includes(v)).map(v=><option key={v} value={v}>{v}</option>)}</select><ChevronDown size={13} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#99938B]"/></label>
        </div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left"><thead><tr className="bg-[#FAF9F7]">{columns.map(col=><th key={col} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#99938B]">{col==="id"?"ID":col.replace(/([A-Z])/g," $1")}</th>)}<th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#99938B]">Action</th></tr></thead><tbody className="divide-y divide-[#EEEAE5]">{filtered.map((row,i)=><tr key={row.id||i} onClick={module==="orders"?()=>router.push(`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="customers"?()=>router.push(`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="ambassadors"?()=>router.push(`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):module==="manufacturers"?()=>router.push(`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`):undefined} onKeyDown={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();router.push(module==="orders"?`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:module==="customers"?`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:module==="ambassadors"?`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`:`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`);}}:undefined} tabIndex={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?0:undefined} role={module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?"link":undefined} aria-label={module==="orders"?`View details for order ${row.id}`:module==="customers"?`View profile for ${row.name}`:module==="ambassadors"?`View ambassador profile for ${row.name}`:module==="manufacturers"?`View manufacturer profile for ${row.name}`:undefined} className={`hover:bg-[#FCFBFA] ${module==="orders"||module==="customers"||module==="ambassadors"||module==="manufacturers"?"cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#B8A99A]":""}`}>{columns.map((col,colIndex)=><td key={col} className="max-w-[230px] px-4 py-3 text-sm text-[#625A53]">{col==="status"||col==="payment"?<Pill value={row[col]}/>:col==="id"&&(module==="products"||module==="stock"&&stockTab==="overview")?<div className="flex items-center gap-3"><ProductThumbnail row={row}/><span className="font-semibold text-[#45413D]">{row[col]}</span></div>:module==="orders"&&col==="id"?<button type="button" onClick={()=>router.push(`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="font-semibold text-[#625A53] underline decoration-[#C9BFB5] underline-offset-4 hover:text-[#34312E]">{row[col]}</button>:<span className={col==="id"?"font-semibold text-[#45413D]":""}>{row[col]}</span>}</td>)}<td className="px-4 py-3">{module==="orders"?<div className="flex items-center gap-2"><button onClick={()=>router.push(`/admin/dashboard/orders/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-xs hover:bg-[#F4F1ED]"><Eye size={13}/> Details</button>{actionButton(row)}</div>:module==="customers"?<button onClick={()=>router.push(`/admin/dashboard/customers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View profile</button>:module==="ambassadors"?<button onClick={()=>router.push(`/admin/dashboard/ambassadors/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View profile</button>:module==="manufacturers"?<button onClick={()=>router.push(`/admin/dashboard/manufacturers/${row.id}?record=${encodeURIComponent(JSON.stringify(row))}`)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> View profile</button>:module==="histories"||module==="products"||module==="stock"?<button onClick={()=>setSelected(row)} className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-2.5 py-1.5 text-sm hover:bg-[#F4F1ED]"><Eye size={13}/> Details</button>:actionButton(row)}</td></tr>)}{filtered.length===0&&<tr><td colSpan={columns.length+1} className="px-4 py-10 text-center text-sm text-[#99938B]">No matching records found.</td></tr>}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-[#E6E2DC] px-4 py-3 text-[11px] text-[#99938B]"><span>Showing {filtered.length} of {rows.length} sample records</span><span>Demo workspace</span></div>
    </section>

    
    {module==="orders" && <section className="admin-card p-5"><h3 className="font-semibold text-[#34312E]">Order lifecycle</h3><div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#77736D]">{["Order placed","Order confirmed","In production","Production completed","Quality check","Ready for dispatch","Dispatched","Completed"].map((s,i)=><span key={s} className="flex items-center gap-2"><span className="rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-2.5 py-2">{s}</span>{i!==7&&<span>→</span>}</span>)}</div><p className="mt-3 text-xs text-[#99938B]">Use the three-dot action menu to advance to a later stage or revert to a previously completed stage. Reverts require a reason. This is a local demo interaction; a live implementation must save the selected stage, actor, previous stage, new stage and reason to the shared order history.</p></section>}
    {module==="payments" && <section className="admin-card p-5"><div className="flex items-start gap-2"><AlertCircle size={17} className="mt-0.5 text-[#8B8178]"/><div><h3 className="font-semibold text-[#34312E]">Payment safety</h3><p className="mt-1 text-xs leading-5 text-[#77736D]">A live payout must use a provider-supported transfer flow and verify the provider transaction before recording success. The “Simulate paid” button only changes this page's sample state; it does not transfer funds, verify a real transaction or store a real transaction ID.</p></div></div></section>}
    {module==="histories" && <p className="text-xs text-[#99938B]">History records are immutable in the live system. This demo uses illustrative entries and does not write to a central audit log.</p>}

    {selected && <div className="fixed inset-0 z-[80] grid place-items-center bg-[#292725]/35 p-4" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-xl" onClick={e=>e.stopPropagation()}><div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-wider text-[#99938B]">Record details</p><h3 className="mt-1 text-lg font-semibold text-[#34312E]">{selected.name||selected.customer||selected.activity||selected.id}</h3></div><button onClick={()=>setSelected(null)} className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={18}/></button></div>{module==="orders"&&<div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Customer details</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.customer}</p><p className="mt-1 text-xs text-[#625A53]">{selected.customerEmail}</p><p className="mt-1 text-xs text-[#625A53]">{selected.customerPhone}</p></div>
        <div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Order summary</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.item}</p><p className="mt-1 text-xs text-[#625A53]">Order date: {selected.orderDate}</p><p className="mt-1 text-xs text-[#625A53]">Order ID: {selected.id}</p></div>
      </div>
      <div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Pricing &amp; payment</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span className="text-[#77736D]">Subtotal</span><strong className="text-right text-[#45413D]">{selected.subtotal}</strong><span className="text-[#77736D]">Tax</span><strong className="text-right text-[#45413D]">{selected.tax}</strong><span className="text-[#77736D]">Total amount</span><strong className="text-right text-[#34312E]">{selected.amount}</strong><span className="text-[#77736D]">Payment method</span><strong className="text-right text-[#45413D]">{selected.paymentMethod}</strong><span className="text-[#77736D]">Payment status</span><span className="text-right"><Pill value={selected.payment}/></span></div></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Fulfilment</p><p className="mt-2 text-xs text-[#77736D]">Assigned manufacturer</p><p className="mt-1 text-sm font-semibold text-[#45413D]">{selected.manufacturer}</p><p className="mt-3 text-xs text-[#77736D]">Order status</p><div className="mt-1"><Pill value={selected.status}/></div></div><div className="rounded-xl bg-[#FAF9F7] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Expected date</p><p className="mt-2 text-sm font-semibold text-[#45413D]">{selected.expected}</p><p className="mt-1 text-[11px] text-[#99938B]">Expected fulfilment date · sample record</p></div></div>
      <div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Delivery address</p><p className="mt-2 text-xs leading-5 text-[#625A53]">{selected.deliveryAddress}</p></div>
    </div>}
    {(module==="products"||module==="stock")&&<div className="mt-4 flex items-center gap-4 rounded-xl border border-[#EEEAE5] bg-[#FAF9F7] p-3"><img src={productImageFor({...selected,name:selected.name||selected.product||"Product"})} alt={selected.name||selected.product||"Product"} className="h-28 w-28 shrink-0 rounded-lg border border-[#E6E2DC] bg-white object-cover"/><div><p className="text-sm font-semibold text-[#34312E]">{selected.name||selected.product||"Product"}</p><p className="mt-1 text-xs text-[#77736D]">{selected.variant||"Product image"}</p><p className="mt-2 text-[11px] text-[#99938B]">Illustrative product image</p></div></div>}<div className="mt-4 divide-y divide-[#EEEAE5]">{Object.entries(selected).map(([k,v])=><div key={k} className="flex justify-between gap-4 py-2.5 text-xs"><span className="capitalize text-[#99938B]">{k.replace(/([A-Z])/g," $1")}</span><span className="max-w-[65%] text-right font-medium text-[#45413D]">{v}</span></div>)}</div><p className="mt-4 rounded-lg bg-[#F7F6F3] p-3 text-[11px] leading-5 text-[#77736D]">Sample record for demonstration only. Live customer, payment and audit records will come from the application's central data.</p></div></div>}
  </div>;
}
