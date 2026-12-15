"use client";

import { useEffect, useState } from "react";
import {
  approveAmbassadorApplication,
  getManufacturerSession,
  readApplications,
  rejectAmbassadorApplication,
  type SharedAmbassadorApplication,
} from "@/lib/portal-data";

export function ManufacturerAmbassadorApplications() {
  const [applications, setApplications] = useState<SharedAmbassadorApplication[]>([]);
  const [notice, setNotice] = useState("");

  function refresh() {
    setApplications(readApplications().sort((a, b) => {
      if (a.status === "Pending" && b.status !== "Pending") return -1;
      if (a.status !== "Pending" && b.status === "Pending") return 1;
      return b.submittedAt.localeCompare(a.submittedAt);
    }));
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

  function handleApprove(application: SharedAmbassadorApplication) {
    const result = approveAmbassadorApplication(application.id, getManufacturerSession()?.name || "Manufacturer");
    if (!result.application) {
      setNotice("This application is no longer pending. Refresh the list and try again.");
      refresh();
      return;
    }
    setNotice(`${application.name} approved. Referral code: ${result.account?.referralCode || "already assigned"}.`);
    refresh();
  }

  function handleReject(application: SharedAmbassadorApplication) {
    const reason = window.prompt("Enter the reason for rejecting this application:");
    if (!reason?.trim()) {
      setNotice("A reason is required to reject an Ambassador application.");
      return;
    }
    rejectAmbassadorApplication(application.id, reason.trim(), getManufacturerSession()?.name || "Manufacturer");
    setNotice(`${application.name}'s application was rejected. The review note was saved.`);
    refresh();
  }

  const pending = applications.filter((application) => application.status === "Pending");
  const reviewed = applications.filter((application) => application.status !== "Pending");

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-secondary">Partner operations</p>
        <h1 className="mt-1 text-2xl font-semibold text-primary">Ambassador Applications</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-on-surface-variant">
          Review customer applications. Approval creates or reactivates the Ambassador account and assigns the official referral identity.
        </p>
      </header>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-primary">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-xs font-semibold underline">Dismiss</button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-primary">Pending review</h2>
          <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">{pending.length} pending</span>
        </div>
        {pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant">
            No Ambassador applications are waiting for review.
          </div>
        ) : pending.map((application) => (
          <article key={application.id} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-4 sm:flex-row">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-primary">{application.name}</h3>
                <p className="mt-1 text-sm text-on-surface-variant">{application.email} · {application.phone}</p>
                <p className="mt-1 text-xs text-secondary">Submitted {application.submittedAt || "Date unavailable"}</p>
                {application.social && <p className="mt-3 break-all text-sm text-on-surface-variant">Social: {application.social}</p>}
                {application.about && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-on-surface-variant">{application.about}</p>}
              </div>
              <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                <button type="button" onClick={() => handleApprove(application)} className="rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-on-primary">Approve</button>
                <button type="button" onClick={() => handleReject(application)} className="rounded-full border border-error/40 px-4 py-2.5 text-xs font-semibold text-error">Reject</button>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Application history</h2>
        {reviewed.length === 0 ? (
          <p className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-sm text-on-surface-variant">Reviewed applications will appear here.</p>
        ) : reviewed.map((application) => (
          <article key={application.id} className="flex flex-col justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:flex-row sm:items-center">
            <div>
              <p className="font-semibold text-primary">{application.name}</p>
              <p className="mt-1 text-xs text-on-surface-variant">{application.email} · {application.submittedAt}</p>
              {application.reviewNotes && <p className="mt-2 text-xs text-on-surface-variant">Review note: {application.reviewNotes}</p>}
              {application.referralCode && <p className="mt-1 text-xs text-secondary">Referral code: {application.referralCode}</p>}
            </div>
            <span className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold ${application.status === "Approved" ? "border-primary/20 bg-primary-container text-primary" : "border-error/20 bg-error-container/40 text-error"}`}>{application.status}</span>
          </article>
        ))}
      </section>
      <p className="text-xs leading-5 text-on-surface-variant">
        Removal policy: do not delete an approved Ambassador account because referral and commission history may be linked to it. Deactivate access instead; reactivation preserves the same referral identity.
      </p>
    </div>
  );
}
