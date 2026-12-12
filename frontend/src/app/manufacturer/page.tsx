"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Camera,
  ClipboardCheck,
  Factory,
  PackageCheck,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";

const capabilities = [
  {
    icon: Boxes,
    title: "Products & Collections",
    description:
      "Create and maintain products, albums, frames, calendars, collections, pricing and availability.",
  },
  {
    icon: ClipboardCheck,
    title: "Orders & Production",
    description:
      "Review incoming orders, verify customer uploads, assign production work and monitor progress.",
  },
  {
    icon: Users,
    title: "Customer & Ambassador Management",
    description:
      "Manage customer support and approved ambassadors, referrals, commissions and account status.",
  },
  {
    icon: WalletCards,
    title: "Payments & Payouts",
    description:
      "Review payment records, refunds, commission calculations and ambassador payout requests.",
  },
  {
    icon: PackageCheck,
    title: "Quality & Dispatch",
    description:
      "Coordinate quality checks, packing, dispatch updates and delivery tracking.",
  },
  {
    icon: ShieldCheck,
    title: "Staff Access & Oversight",
    description:
      "Give authorized team members access to the operational tools and information required for their roles.",
  },
];

export default function ManufacturerPortalPage() {
  return (
    <main className="flex-1">
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface/95 backdrop-blur">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-gold-shimmer text-on-tertiary">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-headline text-lg font-semibold text-primary sm:text-xl">
              Mindful Photography
            </span>
          </Link>
          <Link
            href="/manufacturer/login"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-label text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-secondary"
          >
            Manufacturer Login
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden border-b-4 border-tertiary border-gold-frame bg-gradient-to-br from-primary via-secondary to-primary text-on-primary">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 h-44 w-full opacity-90 md:h-56"
        >
          <defs>
            <linearGradient id="silkManufacturer" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#70234F" stopOpacity="0.75" />
              <stop offset="50%" stopColor="#D78AA9" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#541638" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            fill="url(#silkManufacturer)"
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

        <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 md:px-8 md:py-20 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <span className="self-start rounded-full border border-tertiary bg-primary/80 px-3 py-1 font-label text-xs font-semibold text-on-primary">
              Mindful Photography · Business Operations
            </span>
            <h1 className="font-headline text-4xl font-semibold leading-tight text-balance text-on-primary md:text-5xl">
              From every order to every
              <span className="text-tertiary"> finished keepsake.</span>
            </h1>
            <p className="max-w-prose text-base leading-relaxed text-on-primary/90 md:text-lg">
              The Manufacturer Portal brings the business operations of Mindful
              Photography into one secure workspace—from product management and
              customer orders to production, quality checks, dispatch and
              ambassador coordination.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/manufacturer/login"
                className="inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-7 py-3.5 font-label text-sm font-semibold text-on-tertiary shadow-lg transition-opacity hover:opacity-95"
              >
                Enter Manufacturer Portal
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#portal-capabilities"
                className="inline-flex items-center rounded-full border border-white/50 px-6 py-3.5 font-label text-sm font-semibold text-on-primary transition-colors hover:bg-white/10"
              >
                Explore capabilities
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 lg:justify-self-end">
            <div className="w-full max-w-md overflow-hidden rounded-t-full rounded-b-2xl border-4 border-tertiary border-gold-frame bg-primary p-2 shadow-xl">
              <img
                src="/images/portal_ambassador.jpg"
                alt="Mindful Photography manufacturer operations"
                className="h-80 w-full rounded-t-full rounded-b-xl object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <span className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-secondary">
            One workspace · Connected operations
          </span>
          <h2 className="mt-2 font-headline text-3xl font-semibold text-primary md:text-4xl">
            Everything the business needs to run
          </h2>
          <p className="mt-3 leading-relaxed text-on-surface-variant">
            Authorized manufacturer staff can manage the complete order
            lifecycle while each team member only accesses the functions
            permitted for their role.
          </p>
        </div>

        <div id="portal-capabilities" className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="flex flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary-container text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="font-headline text-xl font-semibold text-primary">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                {description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-outline-variant bg-primary-container py-14">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 md:px-8 lg:grid-cols-2">
          <div>
            <span className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-secondary">
              A connected workflow
            </span>
            <h2 className="mt-2 font-headline text-3xl font-semibold text-primary md:text-4xl">
              Keep every stage moving together.
            </h2>
            <p className="mt-3 leading-relaxed text-on-surface-variant">
              Customer purchases, ambassador referrals and manufacturer
              fulfilment are connected. Order and production updates can move
              through the same workflow, keeping the right information available
              to the right portal.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ["01", "Receive", "Orders and customer requirements"],
              ["02", "Review", "Payments and uploaded photographs"],
              ["03", "Produce", "Manufacturing and quality checks"],
              ["04", "Deliver", "Packing, dispatch and order updates"],
            ].map(([number, title, detail]) => (
              <div
                key={number}
                className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm"
              >
                <span className="font-label text-xs font-bold text-tertiary">
                  {number}
                </span>
                <h3 className="mt-1 font-headline text-xl font-semibold text-primary">
                  {title}
                </h3>
                <p className="mt-1 text-sm text-on-surface-variant">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <div className="relative overflow-hidden rounded-2xl border-4 border-tertiary border-gold-frame bg-gradient-to-br from-primary via-secondary to-primary px-6 py-10 text-center shadow-lg sm:px-10 md:py-14">
          <div className="relative z-10 mx-auto max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-tertiary bg-white/10 px-3 py-1 text-xs font-semibold text-on-primary">
              <Factory className="h-4 w-4" aria-hidden="true" />
              Authorized manufacturer access
            </span>
            <h2 className="mt-4 font-headline text-3xl font-semibold leading-tight text-on-primary md:text-4xl">
              Ready to manage your operations?
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-on-primary/85 md:text-base">
              Sign in with your authorized Manufacturer account to access the
              operational dashboard. Manufacturer accounts are managed
              separately from customer and ambassador accounts.
            </p>
            <Link
              href="/manufacturer/login"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-7 py-3.5 font-label text-sm font-semibold text-on-tertiary shadow-md transition-opacity hover:opacity-95"
            >
              Manufacturer Sign In
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
