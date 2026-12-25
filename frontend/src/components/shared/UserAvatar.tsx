"use client";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import React from "react";
import { User } from "lucide-react";

interface UserAvatarProps {
  avatarUrl?: string;
  name?: string;
  size?: "sm" | "md" | "lg";
}

function getInitials(name?: string): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function UserAvatar({
  avatarUrl,
  name,
  size = "sm",
}: UserAvatarProps) {
  const sizeClass =
    size === "lg"
      ? "w-20 h-20 text-xl"
      : size === "md"
      ? "w-10 h-10 text-sm"
      : "w-9 h-9 text-xs";

  const initials = getInitials(name);

  if (avatarUrl) {
    return (
      <span
        className={`${sizeClass} rounded-full overflow-hidden border-2 border-tertiary inline-flex items-center justify-center shrink-0 bg-primary-container shadow-sm`}
      >
        <NativeMediaImage
          src={avatarUrl}
          alt={name ? `${name} profile picture` : "User profile picture"}
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      aria-label={name ? `${name} avatar` : "Default user avatar"}
      className={`${sizeClass} rounded-full border-2 border-tertiary bg-gradient-to-br from-primary to-secondary text-on-primary inline-flex items-center justify-center shrink-0 font-label font-semibold shadow-sm`}
    >
      {initials ? (
        <span>{initials}</span>
      ) : (
        <User className="w-4 h-4" aria-hidden="true" />
      )}
    </span>
  );
}
