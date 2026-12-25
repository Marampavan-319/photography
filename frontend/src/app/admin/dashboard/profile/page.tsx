"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, KeyRound, Pencil, Save, UserRound, X } from "lucide-react";
import {
  AdminAuthError,
  fetchAdminProfileWithApi,
  readStoredAdminAuthSession,
  updateAdminPasswordWithApi,
  updateAdminProfileWithApi,
} from "@/lib/adminAuth";
import { useRouter } from "next/navigation";

type Profile = { name: string; email: string; phone: string; address: string; photo: string };
const avatarKeyForUser = (userId: string) => `mindful_admin_avatar_${userId}`;
const EMPTY_PROFILE: Profile = { name: "Admin", email: "", phone: "", address: "", photo: "" };

export default function AdminProfilePage() {
  const router = useRouter();
  const [adminUserId, setAdminUserId] = useState<string>("");
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [draft, setDraft] = useState<Profile>(EMPTY_PROFILE);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    let active = true;
    const storedUserId = readStoredAdminAuthSession()?.userId || "";
    if (storedUserId) setAdminUserId(storedUserId);

    void fetchAdminProfileWithApi()
      .then((serverProfile) => {
        if (!active) return;
        setAdminUserId(serverProfile.userId);
        let localAvatar = "";
        try {
          localAvatar = localStorage.getItem(avatarKeyForUser(serverProfile.userId)) || "";
        } catch {
          localAvatar = "";
        }
        const value: Profile = {
          name: serverProfile.name || "Admin",
          email: serverProfile.email || "",
          phone: serverProfile.phone || "",
          address: serverProfile.city || "",
          photo: localAvatar,
        };
        setProfile(value);
        setDraft(value);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof AdminAuthError && err.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setMessage(
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to load Admin profile from the server."
        );
      });

    return () => {
      active = false;
    };
  }, [router]);

  function startEditing() {
    setDraft(profile);
    setMessage("");
    setIsEditing(true);
    setIsResettingPassword(false);
  }

  function cancelEditing() {
    setDraft(profile);
    setIsEditing(false);
    setMessage("");
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Please choose an image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Please choose an image smaller than 5 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft((current) => ({ ...current, photo: reader.result as string }));
        setMessage("");
      }
    };
    reader.onerror = () => setMessage("The selected image could not be loaded. Please try another file.");
    reader.readAsDataURL(file);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingProfile) return;
    setIsSavingProfile(true);
    setMessage("");
    try {
      const patch: { name?: string; phone?: string; city?: string } = {};
      const nextName = draft.name.trim();
      const nextPhone = draft.phone.trim();
      const nextCity = draft.address.trim();
      if (nextName.length >= 2) patch.name = nextName;
      if (nextPhone.length >= 7) patch.phone = nextPhone;
      if (nextCity !== (profile.address || "")) patch.city = nextCity;

      let updated = { ...profile };
      if (Object.keys(patch).length > 0) {
        const saved = await updateAdminProfileWithApi(patch);
        updated = {
          ...updated,
          name: saved.name || updated.name,
          email: saved.email || updated.email,
          phone: saved.phone || "",
          address: saved.city || "",
        };
      }
      if (adminUserId) {
        try {
          if (draft.photo) {
            localStorage.setItem(avatarKeyForUser(adminUserId), draft.photo);
          } else {
            localStorage.removeItem(avatarKeyForUser(adminUserId));
          }
          updated.photo = draft.photo;
        } catch {
          // Non-fatal local display avatar error
        }
      }
      setProfile(updated);
      setDraft(updated);
      setIsEditing(false);
      setMessage("Your profile changes have been saved.");
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to save profile changes."
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  function openPasswordReset() {
    setIsEditing(false);
    setIsResettingPassword(true);
    setPasswordMessage("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  function cancelPasswordReset() {
    setIsResettingPassword(false);
    setPasswordMessage("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isUpdatingPassword) return;
    if (!currentPassword) {
      setPasswordMessage("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordMessage("Use at least 8 characters for the new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage("The new passwords do not match.");
      return;
    }
    setIsUpdatingPassword(true);
    setPasswordMessage("");
    try {
      await updateAdminPasswordWithApi(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Your password has been updated successfully.");
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setPasswordMessage(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to update password."
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  function Detail({ label, value }: { label: string; value: string }) {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">{label}</p>
        <p className="mt-2 break-words text-sm font-medium text-[#111827]">{value || "Not provided"}</p>
      </div>
    );
  }

  function ProfilePhoto({ photo, size = "h-20 w-20" }: { photo: string; size?: string }) {
    return (
      <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-full border border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]`}>
        {photo ? <img src={photo} alt="Admin profile" className="h-full w-full object-cover" /> : <UserRound size={32} strokeWidth={1.6} />}
      </span>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#FF5C35]">Account settings</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111827]">Admin Profile</h1>
        <p className="mt-2 text-sm text-[#6B7280]">View your account information and manage your profile settings.</p>
      </div>

      <section className="admin-card p-5 sm:p-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <ProfilePhoto photo={profile.photo} size="h-14 w-14" />
            <div>
              <h2 className="font-semibold text-[#111827]">Personal information</h2>
              <p className="text-sm text-[#6B7280]">{isEditing ? "Update your details and profile picture." : "Your account details are displayed below."}</p>
            </div>
          </div>
          {!isEditing && !isResettingPassword && (
            <button type="button" onClick={startEditing} className="admin-button inline-flex items-center gap-2">
              <Pencil size={16} /> Edit profile
            </button>
          )}
        </div>

        {!isEditing ? (
          <div className="space-y-5">
            <div className="flex items-center gap-4 rounded-xl border border-[#E5E7EB] p-4">
              <ProfilePhoto photo={profile.photo} />
              <div><p className="font-semibold text-[#111827]">{profile.name || "Admin"}</p><p className="text-sm text-[#6B7280]">Admin profile picture</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Detail label="Full name" value={profile.name} />
              <Detail label="Email address" value={profile.email} />
              <Detail label="Phone number" value={profile.phone} />
              <Detail label="Address" value={profile.address} />
            </div>
            {message && <p role="status" className="text-sm font-medium text-[#1E9E63]">{message}</p>}
            {!isResettingPassword && (
              <div className="border-t border-[#E5E7EB] pt-5">
                <button type="button" onClick={openPasswordReset} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#111827] transition hover:bg-[#FFF4F0] hover:border-[#FF5C35]">
                  <KeyRound size={16} /> Reset password
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E5E7EB] p-4">
              <ProfilePhoto photo={draft.photo} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#111827]">Profile picture</p>
                <p className="mt-1 text-xs text-[#6B7280]">Choose an image from your device. JPG, PNG, or other image formats up to 5 MB.</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]">
                    <ImagePlus size={16} /> Upload picture
                    <input className="sr-only" type="file" accept="image/*" onChange={handlePhotoChange} />
                  </label>
                  {draft.photo && <button type="button" onClick={() => setDraft({ ...draft, photo: "" })} className="text-sm font-medium text-red-600 hover:text-red-700">Remove picture</button>}
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#111827]">Full name<input className="admin-input mt-2" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required /></label>
              <label className="block text-sm font-medium text-[#111827]">Email address<input className="admin-input mt-2" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} required /></label>
              <label className="block text-sm font-medium text-[#111827]">Phone number<input className="admin-input mt-2" type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="Enter phone number" /></label>
            </div>
            <label className="block text-sm font-medium text-[#111827]">Address<textarea className="admin-input mt-2 min-h-24 resize-y" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Enter your address" /></label>
            {message && <p role="status" className="text-sm font-medium text-[#FF5C35]">{message}</p>}
            <div className="flex flex-wrap gap-3 pt-2">
              <button className="admin-button inline-flex items-center gap-2" type="submit"><Save size={16} /> Save changes</button>
              <button type="button" onClick={cancelEditing} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#6B7280] hover:bg-[#F8F9FA]"><X size={16} /> Cancel</button>
            </div>
          </form>
        )}
      </section>

      {isResettingPassword && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelPasswordReset();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-password-title"
            className="admin-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#FFFFFF] p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#FFF4F0] text-[#FF5C35]"><KeyRound size={21} /></span>
                <div><h2 id="reset-password-title" className="font-semibold text-[#111827]">Reset password</h2><p className="text-sm text-[#6B7280]">Only you can submit a password change for this Admin account.</p></div>
              </div>
              <button type="button" onClick={cancelPasswordReset} aria-label="Close password reset" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={18} /></button>
            </div>
            <form onSubmit={changePassword} className="space-y-4">
              <label className="block text-sm font-medium text-[#111827]">Current password<input className="admin-input mt-2" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label>
              <label className="block text-sm font-medium text-[#111827]">New password<input className="admin-input mt-2" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
              <label className="block text-sm font-medium text-[#111827]">Confirm new password<input className="admin-input mt-2" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></label>
              {passwordMessage && <p role="status" className="text-sm font-medium text-[#FF5C35]">{passwordMessage}</p>}
              <div className="flex flex-wrap gap-3 pt-2">
                <button className="admin-button inline-flex items-center gap-2" type="submit"><KeyRound size={16} /> Update password</button>
                <button type="button" onClick={cancelPasswordReset} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button>
              </div>
            </form>
            <p className="mt-5 text-xs leading-5 text-[#6B7280]">Password updates are not active until secure server-side authentication is connected. Your password is not saved in browser storage.</p>
          </section>
        </div>
      )}

      <p className="mt-5 text-xs leading-5 text-[#6B7280]">Profile details and picture are saved in this browser for the current demo. Password updates require secure server-side authentication; no password is stored in browser storage.</p>
    </div>
  );
}
