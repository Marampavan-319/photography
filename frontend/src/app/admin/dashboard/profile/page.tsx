"use client";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { backendProfile, backendUpdateProfile, backendSaveAvatar, refreshBackendAvatar, backendProfileAddress } from "@/lib/backend-v2";
import { ImagePlus, KeyRound, Pencil, Save, UserRound, X } from "lucide-react";

type Profile = { name: string; email: string; phone: string; address: string; photo: string };
const EMPTY_PROFILE: Profile = { name: "Admin", email: "", phone: "", address: "", photo: "" };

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
      {photo ? <NativeMediaImage width={400} height={300} src={photo} alt="Admin profile" className="h-full w-full object-cover" /> : <UserRound size={32} strokeWidth={1.6} />}
    </span>
  );
}


export default function AdminProfilePage() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [draft, setDraft] = useState<Profile>(EMPTY_PROFILE);
  const [isEditing, setIsEditing] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    const timer=window.setTimeout(()=>{try {
      const authenticated = backendProfile();
      const value = { ...EMPTY_PROFILE, address: backendProfileAddress(), photo: authenticated?.avatarUrl || "", name: authenticated?.name || EMPTY_PROFILE.name, email: authenticated?.email || "", phone: authenticated?.phone || "" };
      setProfile(value);
      setDraft(value);
    } catch {
      setProfile(EMPTY_PROFILE);
      setDraft(EMPTY_PROFILE);
    }},0);return()=>window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if(isEditing)return;
    let alive=true;
    const sync=()=>{const photo=backendProfile()?.avatarUrl;if(alive&&photo)setProfile(current=>({...current,photo}));};
    const refresh=()=>{void refreshBackendAvatar().then(photo=>{if(alive)setProfile(current=>({...current,photo}));}).catch(()=>{});};
    const initial=window.setTimeout(refresh,0);
    window.addEventListener("mp-portal-data-updated",sync);
    const timer=window.setInterval(refresh,45*60*1000);
    return ()=>{alive=false;window.clearTimeout(initial);window.clearInterval(timer);window.removeEventListener("mp-portal-data-updated",sync);};
  },[isEditing]);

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
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
      setMessage("Please choose a JPEG, PNG or WebP image.");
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
    if(saving)return;
    setSaving(true);
    const value = { ...draft, name: draft.name.trim(), email: draft.email.trim() };
    try {
      if(value.email.toLowerCase()!==backendProfile()?.email.toLowerCase()) throw Error("Email changes require verified authentication.");
      const saved = await backendUpdateProfile({name:value.name,phone:value.phone,address:value.address});
      const photo=value.photo!==profile.photo ? await backendSaveAvatar(value.photo||null) : saved.avatarUrl||profile.photo;
      const next = {...value,photo,name:saved.name,email:saved.email,phone:saved.phone};
      setProfile(next);
      setDraft(next);
      setIsEditing(false);
      setMessage("Account details and profile picture saved.");
    } catch (error) {
      setMessage((error as Error).message || "Could not save your profile.");
    } finally { setSaving(false); }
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

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setPasswordMessage("Use at least 8 characters for the new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage("The new passwords do not match.");
      return;
    }
    setPasswordMessage("Your details are valid, but password changes are not active yet. Secure server-side authentication must be connected before a password can be updated.");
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
                <p className="mt-1 text-xs text-[#6B7280]">Choose an image from your device. JPEG, PNG or WebP up to 5 MB.</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]">
                    <ImagePlus size={16} /> Upload picture
                    <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} onChange={handlePhotoChange} />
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
              <button className="admin-button inline-flex items-center gap-2" type="submit" disabled={saving}><Save size={16} /> {saving ? "Saving…" : "Save changes"}</button>
              <button type="button" disabled={saving} onClick={cancelEditing} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#6B7280] hover:bg-[#F8F9FA]"><X size={16} /> Cancel</button>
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

      <p className="mt-5 text-xs leading-5 text-[#6B7280]">Name, phone, address and profile picture are stored securely in Supabase. Password updates require secure server-side authentication; no password is stored in browser storage.</p>
    </div>
  );
}
