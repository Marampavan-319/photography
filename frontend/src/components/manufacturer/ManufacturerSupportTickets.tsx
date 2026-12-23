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
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  async function update(
    ticket: ManufacturerSupportTicket,
    status: ManufacturerSupportTicket["status"]
  ) {
    const result = await updateManufacturerSupportTicket(ticket.id, status);
    setNotice(
      result.ok
        ? `${ticket.id} marked ${status}.`
        : result.error || "Ticket could not be updated."
    );
    refresh();
  }

  const openCount = tickets.filter(
    (ticket) => ticket.status !== "Resolved"
  ).length;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#4F46E5]">
          Customer care
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[#111827]">
          Support Requests
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#6B7280]">
          Review customer enquiries and update their visible progress. Customers
          can see the latest status in their Support page.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#6B7280]">All requests</p>
          <p className="mt-1 text-2xl font-semibold text-[#111827] tabular-nums">
            {tickets.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#6B7280]">Open</p>
          <p className="mt-1 text-2xl font-semibold text-[#111827] tabular-nums">
            {openCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#6B7280]">Resolved</p>
          <p className="mt-1 text-2xl font-semibold text-[#1E9E63] tabular-nums">
            {tickets.length - openCount}
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#1E9E63]/30 bg-[#E6F7EE] p-3 text-sm font-medium text-[#1E9E63]"
        >
          {notice}
        </div>
      )}

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center text-sm text-[#6B7280]">
          No customer support requests have been submitted.
        </div>
      ) : (
        tickets.map((ticket) => (
          <article
            key={ticket.id}
            className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-[#111827]">
                    {ticket.subject}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ticket.status === "Resolved"
                        ? "bg-[#E6F7EE] text-[#1E9E63]"
                        : ticket.status === "In Review"
                        ? "bg-[#FFF4F0] text-[#FF5C35]"
                        : "border border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"
                    }`}
                  >
                    {ticket.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#6B7280]">
                  {ticket.name} · {ticket.customerEmail}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Ticket {ticket.id} · {ticket.createdAt}
                  {ticket.orderId ? ` · Order ${ticket.orderId}` : ""}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#111827]">
                  {ticket.message}
                </p>
              </div>
              <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                <button
                  type="button"
                  onClick={() => update(ticket, "In Review")}
                  disabled={
                    ticket.status === "In Review" ||
                    ticket.status === "Resolved"
                  }
                  className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
                >
                  Mark in review
                </button>
                <button
                  type="button"
                  onClick={() => update(ticket, "Resolved")}
                  disabled={ticket.status === "Resolved"}
                  className="rounded-lg bg-[#FF5C35] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Resolve
                </button>
              </div>
            </div>
          </article>
        ))
      )}
      <p className="text-xs leading-5 text-[#6B7280]">
        Removal policy: support tickets are not deleted. Keep the original
        enquiry and status history for customer follow-up and audit.
      </p>
    </div>
  );
}
