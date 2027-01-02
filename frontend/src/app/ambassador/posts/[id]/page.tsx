"use client";

import { refreshBackendBusiness } from "@/lib/backend-v2";
import { useAmbassadorSession } from "@/hooks/useAmbassadorSession";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Download,
  ExternalLink,
  X,
} from "lucide-react";
import {
  getAmbassadorSession,
  markAmbassadorNotificationRead,
} from "@/lib/ambassador-demo";
import {
  getPublishedPostForAmbassador,listPostNotificationsForAmbassador,
  type AdminPost,
  type AdminPostImage,
} from "@/lib/portal-data";
import { AmbassadorShell } from "@/components/ambassador/AmbassadorShell";

export default function AmbassadorPostDetailPage() {
  const params = useParams<{ id: string }>();
  const {session,isError:sessionError,retry}=useAmbassadorSession();
  const [post, setPost] = useState<AdminPost | null>(null);
  const [ready, setReady] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<AdminPostImage | null>(
    null
  );

  useEffect(() => {
    const refresh = () => {
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        setPost(null);setReady(false);
        return;
      }
      const found = getPublishedPostForAmbassador(
        params.id,
        currentSession.ambassadorId
      );
      setPost(found);
      if (found) {
        const notification=listPostNotificationsForAmbassador(currentSession.ambassadorId).find(n=>n.postId===found.id);
        if(notification&&!notification.read)markAmbassadorNotificationRead(currentSession.ambassadorId,notification.id);
      }
      setReady(true);
    };

    if(!session)return;
    const timer = window.setTimeout(()=>{void refreshBackendBusiness(true).then(refresh).catch(()=>setReady(true));},0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [params.id, session]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-sm text-[#6B7280]">
        {sessionError?<button type="button" onClick={retry}>Unable to verify session. Retry</button>:"Loading campus post..."}
      </main>
    );
  }

  if (!post) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="notifications"
        title="Post Unavailable"
        subtitle="Only published posts assigned to your college and Ambassador account are visible here."
      >
        <div className="admin-card p-8 text-center space-y-4">
          <h2 className="text-lg font-semibold text-[#111827]">
            Post Not Found or Restricted
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#6B7280]">
            This post does not exist, is not published yet, or belongs to a
            different college ambassador group.
          </p>
          <Link
            href="/ambassador/dashboard?section=notifications"
            className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#e84e29]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Notifications</span>
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  return (
    <AmbassadorShell
      session={session}
      activeNav="notifications"
      title={post.title}
      subtitle={`${post.college} · Campus Ambassador Post`}
    >
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[110] grid place-items-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
              <p className="text-sm font-semibold text-[#111827] truncate">
                {lightboxImage.title}
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  download={`${lightboxImage.title.replace(/[^a-zA-Z0-9]+/g, "_")}.jpg`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#e84e29]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close image preview"
                  className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F8F9FA]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex max-h-[72vh] items-center justify-center overflow-hidden rounded-xl bg-[#F8F9FA]">
              <NativeMediaImage width={1000} height={700}
                src={lightboxImage.url} privateMedia={lightboxImage.storagePath?{bucket:"photo-campus-posts",path:lightboxImage.storagePath}:undefined}
                alt={lightboxImage.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/ambassador/dashboard?section=notifications"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Notifications</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-3 py-1 font-semibold text-[#4F46E5]">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              {post.college}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-[#6B7280]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {new Date(post.publishedAt || post.createdAt).toLocaleString(
                "en-IN"
              )}
            </span>
          </div>
        </div>

        <section className="admin-card p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
              Published {(post.postType ?? (post.images.length > 0 ? "gallery" : "text")) === "gallery" ? "Gallery" : "Text"} Post
            </p>
            <h2 className="mt-1 font-sans text-2xl font-semibold text-[#111827]">
              {post.title}
            </h2>
            {post.caption && (
              <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#111827]">
                  {post.caption}
                </p>
              </div>
            )}
          </div>

          {post.images.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {post.images.map((img) => (
                <div
                  key={img.id}
                  className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxImage(img)}
                    className="group relative aspect-[4/3] w-full bg-[#F8F9FA] overflow-hidden cursor-pointer"
                  >
                    <NativeMediaImage width={400} height={300}
                      src={img.url} privateMedia={img.storagePath?{bucket:"photo-campus-posts",path:img.storagePath}:undefined}
                      alt={img.title}
                      className="h-full w-full object-contain group-hover:scale-[1.02] transition-transform"
                    />
                    <span className="absolute bottom-2 right-2 rounded-full bg-black/65 p-1.5 text-white opacity-85 group-hover:opacity-100">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] px-3.5 py-2.5">
                    <p className="truncate text-xs font-semibold text-[#111827]">
                      {img.title}
                    </p>
                    <a
                      href={img.url}
                      download={`${img.title.replace(/[^a-zA-Z0-9]+/g, "_")}.jpg`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5E7EB] px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>Save</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AmbassadorShell>
  );
}
