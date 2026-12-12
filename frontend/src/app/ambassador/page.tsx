"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2, Users, ShieldCheck } from "lucide-react";

export default function AmbassadorPortalPage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface/95 backdrop-blur">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-4 md:px-8 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-gold-shimmer text-on-tertiary inline-flex items-center justify-center">
              <Camera className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-headline text-lg sm:text-xl font-semibold text-primary">
              Mindful Photography
            </span>
          </Link>
          <Link
            href="/ambassador/auth"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-label text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-secondary"
          >
            Ambassador Login
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-br from-primary via-secondary to-primary text-on-primary border-b-4 border-tertiary border-gold-frame">
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
            className="pointer-events-none absolute bottom-0 left-0 w-full h-44 md:h-56 opacity-90"
          >
            <defs>
              <linearGradient id="silkAmb" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#70234F" stopOpacity="0.75" />
                <stop offset="50%" stopColor="#D78AA9" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#541638" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <path
              fill="url(#silkAmb)"
              d="M0,192 C280,290 540,90 880,180 C1140,248 1320,120 1440,80 L1440,320 L0,320 Z"
            />
            <path
              fill="none"
              stroke="#D9A45B"
              strokeWidth="2"
              strokeOpacity="0.8"
              d="M0,205 C300,295 560,100 900,188 C1150,252 1330,130 1440,92"
            />
          </svg>

          <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <span className="self-start px-3 py-1 rounded-full bg-primary/80 border border-tertiary font-label text-xs font-semibold text-on-primary">
                Mindful Photography Partner Program
              </span>
              <h1 className="font-headline text-4xl md:text-5xl font-semibold text-on-primary leading-tight text-balance">
                Share Timeless Craft,
                <span className="text-tertiary"> Create Lasting Connections.</span>
              </h1>
              <p className="text-base md:text-lg text-on-primary/90 max-w-prose leading-relaxed">
                Our Ambassador Program is for approved partners who introduce
                Mindful Photography products to their communities. The private
                portal provides access to the tools and information associated
                with an approved Ambassador account.
              </p>
              <div className="pt-2">
                <Link
                  href="/ambassador/auth"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-lg hover:opacity-95"
                >
                  Sign in to Ambassador Portal
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-full max-w-md rounded-t-full rounded-b-xl overflow-hidden border border-outline-variant shadow-lg bg-primary p-2">
                <img
                  src="/images/portal_manufacturer.jpg"
                  alt="Mindful Photography Ambassador Program"
                  className="w-full h-80 object-cover rounded-t-full rounded-b-lg"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 md:px-8 py-14">
          <div className="max-w-3xl mx-auto text-center mb-10">
            <h2 className="font-headline text-3xl md:text-4xl font-semibold text-primary">
              About the Ambassador Program
            </h2>
            <p className="mt-3 text-base text-on-surface-variant leading-relaxed">
              Ambassadors help people discover thoughtful ways to preserve
              photographs and meaningful memories through our studio products.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col gap-3 shadow-sm">
              <span className="w-11 h-11 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-primary">
                Represent the Studio
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Introduce our albums, frames, prints and keepsakes to people in
                your network.
              </p>
            </article>

            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col gap-3 shadow-sm">
              <span className="w-11 h-11 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-primary">
                Approval-Based Access
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                The Ambassador workspace is intended only for accounts reviewed
                and approved by the Manufacturer team.
              </p>
            </article>

            <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col gap-3 shadow-sm">
              <span className="w-11 h-11 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-primary">
                Private Workspace
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Account-specific information is available after an Ambassador
                signs in and their access is verified.
              </p>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
}
