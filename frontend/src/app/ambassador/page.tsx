"use client";

import { catalogueHeroProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Camera, CheckCircle2, Users, ShieldCheck } from "lucide-react";

export default function AmbassadorPortalPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#111827] font-body">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-4 md:px-8 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#18181B] text-white inline-flex items-center justify-center">
              <Camera className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-headline text-lg sm:text-xl font-semibold text-[#111827]">
              Mindful Photography
            </span>
          </Link>
          <Link
            href="/ambassador/auth"
            className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-2.5 font-label text-sm font-semibold text-white transition-colors hover:bg-[#e84e29]"
          >
            Ambassador Login
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-[#F8F9FA] text-[#111827] border-b border-[#E5E7EB]">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <span className="self-start px-3 py-1 rounded-full bg-[#FFF4F0] border border-[#FF5C35]/20 font-label text-xs font-semibold text-[#FF5C35]">
                Mindful Photography Partner Program
              </span>
              <h1 className="font-headline text-4xl md:text-5xl font-semibold text-[#111827] leading-tight text-balance">
                Share Timeless Craft,
                <span className="text-[#FF5C35]"> Create Lasting Connections.</span>
              </h1>
              <p className="text-base md:text-lg text-[#6B7280] max-w-prose leading-relaxed">
                Our Ambassador Program is for approved partners who introduce
                Mindful Photography products to their communities. The private
                portal provides access to the tools and information associated
                with an approved Ambassador account.
              </p>
              <div className="pt-2">
                <Link
                  href="/ambassador/auth"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FF5C35] text-white font-label text-sm font-semibold hover:bg-[#e84e29]"
                >
                  Sign in to Ambassador Portal
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-full max-w-md rounded-2xl overflow-hidden border border-[#E5E7EB] bg-white p-2">
                <Image unoptimized width={448} height={320}
                  {...catalogueHeroProps(catalogueImageSrc("/images/portal_ambassador.jpg", "site:banners"))}
                  alt="Mindful Photography Ambassador Program"
                  className="w-full h-80 object-cover rounded-xl"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 md:px-8 py-14">
          <div className="max-w-3xl mx-auto text-center mb-10">
            <h2 className="font-headline text-3xl md:text-4xl font-semibold text-[#111827]">
              About the Ambassador Program
            </h2>
            <p className="mt-3 text-base text-[#6B7280] leading-relaxed">
              Ambassadors help people discover thoughtful ways to preserve
              photographs and meaningful memories through our studio products.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="bg-white rounded-xl border border-[#E5E7EB] p-6 flex flex-col gap-3">
              <span className="w-11 h-11 rounded-full bg-[#EEF2FF] text-[#4F46E5] inline-flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-[#111827]">
                Represent the Studio
              </h3>
              <p className="text-sm text-[#6B7280] leading-relaxed">
                Introduce our albums, frames, prints and keepsakes to people in
                your network.
              </p>
            </article>

            <article className="bg-white rounded-xl border border-[#E5E7EB] p-6 flex flex-col gap-3">
              <span className="w-11 h-11 rounded-full bg-[#E6F7EE] text-[#1E9E63] inline-flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-[#111827]">
                Approval-Based Access
              </h3>
              <p className="text-sm text-[#6B7280] leading-relaxed">
                The Ambassador workspace is intended only for accounts reviewed
                and approved by the Manufacturer team.
              </p>
            </article>

            <article className="bg-white rounded-xl border border-[#E5E7EB] p-6 flex flex-col gap-3">
              <span className="w-11 h-11 rounded-full bg-[#FDF2F8] text-[#DB2777] inline-flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="font-title text-lg font-semibold text-[#111827]">
                Private Workspace
              </h3>
              <p className="text-sm text-[#6B7280] leading-relaxed">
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
