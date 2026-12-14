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
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-secondary">Customer care</p>
        <h1 className="mt-1 text-2xl font-semibold text-primary">Support Requests</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-on-surface-variant">
          Review customer enquiries and update their visible progress. Customers can see the latest status in their Support page.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4"><p className="text-xs text-on-surface-variant">All requests</p><p className="mt-1 text-2xl font-semibold text-primary">{tickets.length}</p></div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4"><p className="text-xs text-on-surface-variant">Open</p><p className="mt-1 text-2xl font-semibold text-primary">{openCount}</p></div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4"><p className="text-xs text-on-surface-variant">Resolved</p><p className="mt-1 text-2xl font-semibold text-primary">{tickets.length - openCount}</p></div>
      </div>

      {notice && <div role="status" className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-primary">{notice}</div>}

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
          No customer support requests have been submitted.
        </div>
      ) : tickets.map((ticket) => (
        <article key={ticket.id} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-primary">{ticket.subject}</h2>
                <span className="rounded-full border border-outline-variant px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">{ticket.status}</span>
              </div>
              <p className="mt-2 text-sm text-on-surface-variant">{ticket.name} · {ticket.customerEmail}</p>
              <p className="mt-1 text-xs text-secondary">Ticket {ticket.id} · {ticket.createdAt}{ticket.orderId ? ` · Order ${ticket.orderId}` : ""}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-on-surface">{ticket.message}</p>
            </div>
            <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
              <button type="button" onClick={() => update(ticket, "In Review")} disabled={ticket.status === "In Review" || ticket.status === "Resolved"} className="rounded-full border border-outline-variant px-4 py-2.5 text-xs font-semibold text-primary disabled:opacity-40">Mark in review</button>
              <button type="button" onClick={() => update(ticket, "Resolved")} disabled={ticket.status === "Resolved"} className="rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-on-primary disabled:opacity-40">Resolve</button>
            </div>
          </div>
        </article>
      ))}
      <p className="text-xs leading-5 text-on-surface-variant">
        Removal policy: support tickets are not deleted. Keep the original enquiry and status history for customer follow-up and audit.
      </p>
    </div>
  );
}
