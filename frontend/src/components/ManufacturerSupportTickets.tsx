"use client";

import { useEffect, useState } from "react";
import {
  listManufacturerSupportTickets,
  updateManufacturerSupportTicket,
  type ManufacturerSupportTicket,
} from "@/lib/portal-data";

export function ManufacturerSupportTickets() {
  const [tickets, setTickets] = useState<ManufacturerSupportTicket[]>([]);
  const [notice, setNotice] = useState("");

  function refresh() {
    setTickets(listManufacturerSupportTickets());
  }

  useEffect(() => {
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  function update(ticket: ManufacturerSupportTicket, status: ManufacturerSupportTicket["status"]) {
    const result = updateManufacturerSupportTicket(ticket.id, status);
    setNotice(result.ok ? `${ticket.id} marked ${status}.` : result.error || "Ticket could not be updated.");
    refresh();
  }

  const openCount = tickets.filter((ticket) => ticket.status !== "Resolved").length;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#77736D]">Customer care</p>
        <h1 className="mt-1 text-2xl font-semibold text-[#34312E]">Support Requests</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#77736D]">
          Review customer enquiries and update their visible progress. Customers can see the latest status in their Support page.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">All requests</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{tickets.length}</p></div>
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">Open</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{openCount}</p></div>
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">Resolved</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{tickets.length - openCount}</p></div>
      </div>

      {notice && <div role="status" className="rounded-xl border border-[#E6E2DC] bg-white p-3 text-sm text-[#34312E]">{notice}</div>}

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E6E2DC] bg-white p-8 text-center text-sm text-[#77736D]">
          No customer support requests have been submitted.
        </div>
      ) : tickets.map((ticket) => (
        <article key={ticket.id} className="rounded-xl border border-[#E6E2DC] bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-[#34312E]">{ticket.subject}</h2>
                <span className="rounded-lg border border-[#E6E2DC] px-2.5 py-1 text-[11px] font-semibold text-[#77736D]">{ticket.status}</span>
              </div>
              <p className="mt-2 text-sm text-[#77736D]">{ticket.name} · {ticket.customerEmail}</p>
              <p className="mt-1 text-xs text-[#77736D]">Ticket {ticket.id} · {ticket.createdAt}{ticket.orderId ? ` · Order ${ticket.orderId}` : ""}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#34312E]">{ticket.message}</p>
            </div>
            <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
              <button type="button" onClick={() => update(ticket, "In Review")} disabled={ticket.status === "In Review" || ticket.status === "Resolved"} className="rounded-lg border border-[#E6E2DC] px-4 py-2.5 text-xs font-semibold text-[#34312E] disabled:opacity-40">Mark in review</button>
              <button type="button" onClick={() => update(ticket, "Resolved")} disabled={ticket.status === "Resolved"} className="rounded-lg bg-[#8B8178] px-4 py-2.5 text-xs font-semibold text-on-primary disabled:opacity-40">Resolve</button>
            </div>
          </div>
        </article>
      ))}
      <p className="text-xs leading-5 text-[#77736D]">
        Removal policy: support tickets are not deleted. Keep the original enquiry and status history for customer follow-up and audit.
      </p>
    </div>
  );
}
