"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, KeyRound, Pencil, Save, UserRound, X } from "lucide-react";

type Profile = { name: string; email: string; phone: string; address: string };
const STORAGE_KEY = "mindful_admin_profile";
const EMPTY_PROFILE: Profile = { name: "Admin", email: "admin@test.com", phone: "", address: "" };

export default function AdminProfilePage() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [draft, setDraft] = useState<Profile>(EMPTY_PROFILE);
  const [isEditing, setIsEditing] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const value = { ...EMPTY_PROFILE, ...JSON.parse(saved) };
        setProfile(value);
        setDraft(value);
      }
    } catch {
      setProfile(EMPTY_PROFILE);
      setDraft(EMPTY_PROFILE);
    }
  }, []);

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

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = { ...draft, name: draft.name.trim(), email: draft.email.trim() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    setProfile(value);
    setDraft(value);
    setIsEditing(false);
    setMessage("Your profile changes have been saved.");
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

  function Detail({ label, value }: { label: string; value: string }) {
    return (
      <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-2 break-words text-sm font-medium text-slate-900">{value || "Not provided"}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8">
        <p className="text-sm font-medium text-blue-700">Account settings</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Admin Profile</h1>
        <p className="mt-2 text-sm text-slate-500">View your account information and manage your profile settings.</p>
      </div>

      <section className="admin-card p-5 sm:p-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-500">
              <UserRound size={28} strokeWidth={1.6} />
            </span>
            <div>
              <h2 className="font-semibold">Personal information</h2>
              <p className="text-sm text-slate-500">{isEditing ? "Update the details associated with your Admin account." : "Your account details are displayed below."}</p>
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Detail label="Full name" value={profile.name} />
              <Detail label="Email address" value={profile.email} />
              <Detail label="Phone number" value={profile.phone} />
              <Detail label="Address" value={profile.address} />
            </div>
            {message && <p role="status" className="text-sm text-blue-700">{message}</p>}
            {!isResettingPassword && (
              <div className="border-t border-slate-100 pt-5">
                <button type="button" onClick={openPasswordReset} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">
                  <KeyRound size={16} /> Reset password
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">Full name<input className="admin-input mt-2" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required /></label>
              <label className="block text-sm font-medium text-slate-700">Email address<input className="admin-input mt-2" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} required /></label>
              <label className="block text-sm font-medium text-slate-700">Phone number<input className="admin-input mt-2" type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="Enter phone number" /></label>
            </div>
            <label className="block text-sm font-medium text-slate-700">Address<textarea className="admin-input mt-2 min-h-24 resize-y" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Enter your address" /></label>
            <div className="flex flex-wrap gap-3 pt-2">
              <button className="admin-button inline-flex items-center gap-2" type="submit"><Save size={16} /> Save changes</button>
              <button type="button" onClick={cancelEditing} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"><X size={16} /> Cancel</button>
            </div>
          </form>
        )}
      </section>

      {isResettingPassword && (
        <section className="admin-card mt-6 p-5 sm:p-7">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700"><KeyRound size={21} /></span>
              <div><h2 className="font-semibold">Reset password</h2><p className="text-sm text-slate-500">Only you can submit a password change for this Admin account.</p></div>
            </div>
            <button type="button" onClick={cancelPasswordReset} aria-label="Close password reset" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
          </div>
          <form onSubmit={changePassword} className="max-w-xl space-y-4">
            <label className="block text-sm font-medium text-slate-700">Current password<input className="admin-input mt-2" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label>
            <label className="block text-sm font-medium text-slate-700">New password<input className="admin-input mt-2" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
            <label className="block text-sm font-medium text-slate-700">Confirm new password<input className="admin-input mt-2" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></label>
            {passwordMessage && <p role="status" className="text-sm text-amber-700">{passwordMessage}</p>}
            <div className="flex flex-wrap gap-3 pt-2">
              <button className="admin-button inline-flex items-center gap-2" type="submit"><KeyRound size={16} /> Update password</button>
              <button type="button" onClick={cancelPasswordReset} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
            </div>
          </form>
          <p className="mt-5 text-xs leading-5 text-slate-500">Password updates are not active until secure server-side authentication is connected. Your password is not saved in browser storage.</p>
        </section>
      )}

      <p className="mt-5 text-xs leading-5 text-slate-500">Profile details are saved in this browser for the current demo. Password updates require secure server-side authentication; no password is stored in browser storage.</p>
    </div>
  );
}
