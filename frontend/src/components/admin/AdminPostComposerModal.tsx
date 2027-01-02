"use client";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { backendAmbassadorDirectoryReady, backendAmbassadorDirectoryError, refreshBackendAmbassadorDirectory, refreshBackendColleges } from "@/lib/backend-v2";
import {
  Building2,
  ChevronDown,
  Image as GalleryIcon,
  Send,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  listAmbassadorsByCollege,
  listAvailableColleges,
  publishAdminPost,
  type AdminPostImage,
} from "@/lib/portal-data";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  formatFileSize,
  MAX_UPLOAD_BYTES,
  processCustomerPhotoUpload,
} from "@/lib/photoUpload";

type ComposerImageItem = AdminPostImage & {
  previewUrl?: string;
};

type AdminPostComposerModalProps = {
  open: boolean;
  onClose: () => void;
  adminName: string;
  adminPhoto: string;
  onPublished?: (info: {
    message: string;
    college: string;
    count: number;
    postId: string;
  }) => void;
};

export function AdminPostComposerModal({
  open,
  onClose,
  adminName,
  adminPhoto,
  onPublished,
}: AdminPostComposerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const [postText, setPostText] = useState("");
  const [selectedImages, setSelectedImages] = useState<ComposerImageItem[]>([]);
  const [selectedCollege, setSelectedCollege] = useState("");
  const [colleges, setColleges] = useState<string[]>([]);
  const [recipientState,setRecipientState]=useState<"loading"|"ready"|"error">("loading");
  const [recipientAttempt,setRecipientAttempt]=useState(0);
  const [pendingFileCount, setPendingFileCount] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    let active=true;
    const syncColleges = () => { if(active)setColleges(listAvailableColleges()); };
    const timer = window.setTimeout(()=>{
      setRecipientState("loading");syncColleges();
      void Promise.all([refreshBackendAmbassadorDirectory(),refreshBackendColleges()]).then(()=>{
        if(!active)return;
        syncColleges();
        if(!backendAmbassadorDirectoryReady()||backendAmbassadorDirectoryError())setRecipientState("error");
        else setRecipientState("ready");
      }).catch(()=>{if(active)setRecipientState("error");});
    }, 0);
    window.addEventListener("mp-portal-data-updated", syncColleges);
    window.addEventListener("storage", syncColleges);
    return () => {
      active=false;window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", syncColleges);
      window.removeEventListener("storage", syncColleges);
    };
  }, [open,recipientAttempt]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (confirmOpen && !publishing) {
          setConfirmOpen(false);
        } else if (!publishing) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmOpen, onClose, open, publishing]);

  // Revoke any remaining blob object URLs on unmount to avoid memory leaks.
  useEffect(() => {
    const urlSet = objectUrlsRef.current;
    return () => {
      urlSet.forEach((url) => URL.revokeObjectURL(url));
      urlSet.clear();
    };
  }, []);

  const collegeAmbassadors = selectedCollege ? listAmbassadorsByCollege(selectedCollege) : [];

  if (!open) return null;

  const isReadingFiles = pendingFileCount > 0;
  const hasContent =
    postText.trim().length > 0 || selectedImages.length > 0;
  const canPost = recipientState==="ready" && hasContent && selectedCollege.trim().length > 0;

  function revokeUrl(url?: string) {
    if (!url) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(url);
  }

  function openGalleryPicker(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    fileInputRef.current?.click();
  }

  async function handleFileInputChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    event.stopPropagation();
    // Copy FileList before clearing input.value so browser does not empty the FileList prematurely.
    const pickedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (pickedFiles.length === 0) return;

    setErrorMessage("");
    const validationErrors: string[] = [];
    const accepted: Array<{ file: File; draft: ComposerImageItem }> = [];

    for (const file of pickedFiles) {
      const lowerName = file.name.toLowerCase();
      const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
        lowerName.endsWith(ext)
      );
      const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(
        file.type.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      );

      if (!hasValidMime && !hasValidExt) {
        validationErrors.push(
          `"${file.name}" is not a supported format. Allowed formats: JPG, JPEG, PNG, and WEBP.`
        );
        continue;
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        validationErrors.push(
          `"${file.name}" (${formatFileSize(
            file.size
          )}) exceeds the 5 MB limit.`
        );
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);

      accepted.push({
        file,
        draft: {
          id: `device-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: file.name.replace(/\.[^.]+$/, "") || "Gallery Photo",
          source: "Device Gallery",
          url: previewUrl,
          previewUrl,
        },
      });
    }

    if (validationErrors.length > 0) {
      setErrorMessage(validationErrors[0]);
    }

    if (accepted.length === 0) return;

    // Show immediate object-URL previews in the composer without waiting on compression.
    setSelectedImages((prev) => [...prev, ...accepted.map((item) => item.draft)]);
    setPendingFileCount((count) => count + accepted.length);

    for (const { file, draft } of accepted) {
      try {
        const res = await processCustomerPhotoUpload(file, {
          maxDim: 1200,
          quality: 0.86,
        });
        if (!res.ok) {
          setErrorMessage(res.error);
          revokeUrl(draft.previewUrl);
          setSelectedImages((prev) =>
            prev.filter((img) => img.id !== draft.id)
          );
        } else {
          setSelectedImages((prev) =>
            prev.map((img) =>
              img.id === draft.id ? { ...img, url: res.photo.dataUrl } : img
            )
          );
        }
      } finally {
        setPendingFileCount((count) => Math.max(0, count - 1));
      }
    }
  }

  function removeImage(imageId: string) {
    setErrorMessage("");
    setSelectedImages((prev) => {
      const target = prev.find((img) => img.id === imageId);
      if (target?.previewUrl) {
        revokeUrl(target.previewUrl);
      }
      return prev.filter((img) => img.id !== imageId);
    });
  }

  function handleRequestPost() {
    setErrorMessage("");
    if (!canPost || isReadingFiles) return;
    if (collegeAmbassadors.length === 0) {
      setErrorMessage(
        `No active approved ambassadors belong to ${selectedCollege}. Assign or approve an ambassador for this college first.`
      );
      return;
    }
    setConfirmOpen(true);
  }

  async function handleConfirmPublish() {
    if (!canPost || isReadingFiles) return;
    setPublishing(true);
    const postType = selectedImages.length > 0 ? "gallery" : "text";
    const persistableImages: AdminPostImage[] = selectedImages.map(
      ({ id, url, title, source }) => ({ id, url, title, source })
    );

    const result = await publishAdminPost({
      postType,
      caption: postText.trim(),
      images: persistableImages,
      college: selectedCollege,
      createdBy: adminName || "Admin",
    });
    setPublishing(false);
    setConfirmOpen(false);

    if (!result.ok || !result.post) {
      setErrorMessage(result.error || "Unable to publish post.");
      return;
    }

    selectedImages.forEach((img) => revokeUrl(img.previewUrl));

    const count =
      result.notificationCount ?? result.post.ambassadorIds.length;
    const summaryMsg = `Post published to ${count} active ambassador${
      count === 1 ? "" : "s"
    } at ${result.post.college}.`;

    setPostText("");
    setSelectedImages([]);
    setSelectedCollege("");
    setErrorMessage("");

    onPublished?.({
      message: summaryMsg,
      college: result.post.college,
      count,
      postId: result.post.id,
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#292725]/50 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-post-modal-title"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !publishing &&
          !confirmOpen
        ) {
          onClose();
        }
      }}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Keep file input inside modal panel and stop click bubbling so clicking Gallery never triggers backdrop onClose */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            void handleFileInputChange(event);
          }}
        />

        {/* Modal Header: Avatar + Name + Select College dropdown + Close (X) */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-[#E5E7EB] bg-[#18181B] text-[#FFFFFF]">
              {adminPhoto ? (
                <NativeMediaImage width={400} height={300}
                  src={adminPhoto}
                  alt={adminName || "Admin"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserRound size={22} strokeWidth={1.7} />
              )}
            </span>

            <div className="min-w-0">
              <h2
                id="admin-post-modal-title"
                className="truncate text-base font-semibold text-[#111827]"
              >
                {adminName || "Admin"}
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <div className="relative inline-flex items-center">
                  <Building2
                    size={13}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 text-[#6B7280]"
                  />
                  <select
                    aria-label="Select College"
                    disabled={recipientState!=="ready"}
                    value={selectedCollege}
                    onChange={(event) => {
                      setErrorMessage("");
                      setSelectedCollege(event.target.value);
                    }}
                    className="appearance-none rounded-full border border-[#E5E7EB] bg-[#F8F9FA] py-1 pl-8 pr-8 text-xs font-semibold text-[#111827] outline-none transition hover:border-[#FF5C35] focus:border-[#FF5C35] cursor-pointer"
                  >
                    <option value="">Select College</option>
                    {colleges.map((college) => (
                      <option key={college} value={college}>
                        {college}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 text-[#6B7280]"
                  />
                </div>

                {selectedCollege && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      collegeAmbassadors.length > 0
                        ? "bg-[#E6F7EE] text-[#1E9E63]"
                        : "bg-red-50 text-red-600"
                    }`}
                  >
                    <Users size={11} aria-hidden="true" />
                    {collegeAmbassadors.length > 0
                      ? `${collegeAmbassadors.length} active ambassador${
                          collegeAmbassadors.length === 1 ? "" : "s"
                        }`
                      : "No active ambassadors"}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={publishing}
            onClick={onClose}
            aria-label="Close post composer"
            className="rounded-full p-2 text-[#6B7280] transition hover:bg-[#F8F9FA] hover:text-[#111827] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Composer Body: Spacious Textarea + Gallery Previews */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
          {recipientState==="loading"&&<p role="status" className="text-xs text-[#6B7280]">Loading eligible recipients...</p>}
          {recipientState==="error"&&<p role="alert" className="text-xs text-[#B91C1C]">Unable to load eligible recipients. <button type="button" className="underline" onClick={()=>setRecipientAttempt(n=>n+1)}>Retry</button></p>}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-600"
            >
              <span>
                {errorMessage}{" "}
                {selectedCollege && collegeAmbassadors.length === 0 && (
                  <Link
                    href="/admin/dashboard/ambassadors"
                    onClick={onClose}
                    className="font-semibold underline"
                  >
                    Manage Ambassadors
                  </Link>
                )}
              </span>
              <button
                type="button"
                onClick={() => setErrorMessage("")}
                aria-label="Dismiss error"
                className="shrink-0 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <textarea
            value={postText}
            onChange={(event) => {
              setErrorMessage("");
              setPostText(event.target.value);
            }}
            placeholder="Share your thoughts..."
            aria-label="Post content"
            className="min-h-[170px] w-full resize-none border-0 bg-transparent text-[15px] leading-relaxed text-[#111827] placeholder:text-[#6B7280] outline-none sm:min-h-[210px]"
          />

          {selectedImages.length > 0 && (
            <div
              className={`grid gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-2.5 ${
                selectedImages.length === 1 ? "grid-cols-1" : "grid-cols-2"
              }`}
            >
              {selectedImages.map((img) => (
                <div
                  key={img.id}
                  className="group relative overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#FFFFFF]"
                >
                  <div
                    className={`w-full overflow-hidden bg-[#F8F9FA] ${
                      selectedImages.length === 1
                        ? "max-h-80 aspect-[16/10]"
                        : "aspect-[4/3]"
                    }`}
                  >
                    <NativeMediaImage width={400} height={300}
                      src={img.previewUrl || img.url}
                      alt={img.title}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      removeImage(img.id);
                    }}
                    aria-label={`Remove ${img.title}`}
                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#18181B]/80 text-[#FFFFFF] shadow transition hover:bg-[#FF5C35] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer: Only Gallery icon on left + Post button on right */}
        <div className="flex items-center justify-between border-t border-[#E5E7EB] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={isReadingFiles || publishing}
            onClick={openGalleryPicker}
            aria-label="Add photos from gallery"
            title="Gallery"
            className="grid h-10 w-10 place-items-center rounded-full text-[#4F46E5] transition hover:bg-[#FFF4F0] hover:text-[#FF5C35] disabled:opacity-50 cursor-pointer"
          >
            <GalleryIcon size={21} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            disabled={!canPost || publishing || isReadingFiles}
            onClick={handleRequestPost}
            className="rounded-full bg-[#FF5C35] px-5 py-2 text-xs font-semibold text-[#FFFFFF] transition hover:bg-[#E04A26] disabled:cursor-not-allowed disabled:bg-[#E5E7EB] disabled:text-[#6B7280] cursor-pointer"
          >
            {isReadingFiles ? "Loading..." : "Post"}
          </button>
        </div>

        {/* Confirmation overlay before final publish */}
        {confirmOpen && (
          <div
            className="absolute inset-0 z-20 grid place-items-center bg-[#111827]/40 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget && !publishing) {
                setConfirmOpen(false);
              }
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-modal-title"
              className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xl space-y-4"
              onClick={(event) => event.stopPropagation()}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                  Confirm Post
                </p>
                <h3
                  id="confirm-modal-title"
                  className="mt-1 text-base font-semibold text-[#111827]"
                >
                  Publish to {selectedCollege}?
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-[#6B7280]">
                  This post will notify all{" "}
                  <strong className="text-[#111827]">
                    {collegeAmbassadors.length} active ambassador
                    {collegeAmbassadors.length === 1 ? "" : "s"}
                  </strong>{" "}
                  registered under {selectedCollege}. Other colleges will not
                  receive it.
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-full border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#6B7280] hover:bg-[#F8F9FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={handleConfirmPublish}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] disabled:opacity-50 cursor-pointer"
                >
                  <Send size={13} aria-hidden="true" />
                  <span>{publishing ? "Publishing..." : "Confirm & Post"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
