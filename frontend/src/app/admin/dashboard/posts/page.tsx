"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, History, Plus } from "lucide-react";
import { AdminPostComposerModal } from "@/components/admin/AdminPostComposerModal";

const ADMIN_PROFILE_KEY = "mindful_admin_profile";

export default function AdminCreatePostPage() {
  const [open, setOpen] = useState(true);
  const [adminName, setAdminName] = useState("Admin");
  const [adminPhoto, setAdminPhoto] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(ADMIN_PROFILE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          setAdminName(parsed.name || "Admin");
          setAdminPhoto(parsed.photo || "");
        }
      } catch {
        setAdminName("Admin");
        setAdminPhoto("");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4F46E5]">
            Campus Outreach
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">
            Create Post
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Publish text or gallery posts directly to all active ambassadors of
            a selected college.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
          <Link
            href="/admin/dashboard/histories?tab=Posts"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"
          >
            <History size={14} aria-hidden="true" />
            <span>Posts History</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setSuccessMessage("");
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] cursor-pointer"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Open Post Composer</span>
          </button>
        </div>
      </header>

      {successMessage && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] px-4 py-3 text-xs text-[#1E9E63]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <CheckCircle2 size={16} className="text-[#1E9E63] shrink-0" />
            {successMessage}
          </span>
          <Link
            href="/admin/dashboard/histories?tab=Posts"
            className="font-semibold underline"
          >
            View in Posts History
          </Link>
        </div>
      )}

      <AdminPostComposerModal
        open={open}
        onClose={() => setOpen(false)}
        adminName={adminName}
        adminPhoto={adminPhoto}
        onPublished={(info) => setSuccessMessage(info.message)}
      />
    </div>
  );
}
