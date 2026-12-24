"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, RefreshCw } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import {
  clearStoredAmbassadorAuthSession,
  isMatchingAmbassadorSession,
  readStoredAmbassadorAuthSession,
} from "@/lib/ambassadorApi";
import {
  fetchPublicV2InventoryFromApi,
  fetchPublishedCatalogueProductFromApi,
  type ServerCatalogueRecord,
  type ServerPublicV2InventoryRecord,
} from "@/lib/customerPortalApi";
import { AmbassadorShell } from "@/components/AmbassadorShell";

export default function AmbassadorShowcaseProductPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen grid place-items-center text-[#6B7280]">
          Opening product details...
        </main>
      }
    >
      <AmbassadorShowcaseProductInner />
    </Suspense>
  );
}

function AmbassadorShowcaseProductInner() {
  const router = useRouter();
  const params = useParams<{ id: string }>();

  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);
  const [serverProduct, setServerProduct] =
    useState<ServerCatalogueRecord | null>(null);
  const [productLoading, setProductLoading] = useState(true);
  const [productError, setProductError] = useState<string | null>(null);

  const loadProduct = useCallback(async () => {
    setProductLoading(true);
    setProductError(null);
    try {
      const [record, invItems] = await Promise.all([
        fetchPublishedCatalogueProductFromApi(params.id),
        fetchPublicV2InventoryFromApi().catch((): ServerPublicV2InventoryRecord[] => []),
      ]);
      if (!record) {
        setServerProduct(null);
        return;
      }
      const matching = invItems.filter((row) => row.productId === record.id);
      if (matching.length > 0) {
        const activeRows = matching.filter((row) => row.active);
        setServerProduct({
          ...record,
          stock: activeRows.reduce((sum, row) => sum + row.stock, 0),
          paused: activeRows.length === 0,
        });
      } else {
        setServerProduct(record);
      }
    } catch (err) {
      setServerProduct(null);
      setProductError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to load product details from the server."
      );
    } finally {
      setProductLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const storedAuth = readStoredAmbassadorAuthSession();
      const currentSession = getAmbassadorSession();
      if (!isMatchingAmbassadorSession(storedAuth, currentSession)) {
        clearStoredAmbassadorAuthSession();
        setSession(null);
        setReady(false);
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
      void loadProduct();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProduct, router]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        Opening product details...
      </main>
    );
  }

  if (productLoading) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Loading Product"
        subtitle="Fetching live catalogue details..."
      >
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center text-sm text-[#6B7280]">
          Loading product details...
        </div>
      </AmbassadorShell>
    );
  }

  if (productError) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Unable to Load Product"
        subtitle="Catalogue request failed."
      >
        <div
          role="alert"
          className="rounded-2xl border border-[#FF5C35]/30 bg-[#FFF4F0] px-6 py-12 text-center space-y-4"
        >
          <p className="text-sm font-semibold text-[#FF5C35]">
            {productError}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadProduct()}
              className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <Link
              href="/ambassador/showcase"
              className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
              Our Product
            </Link>
          </div>
        </div>
      </AmbassadorShell>
    );
  }

  if (!serverProduct) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Product Not Found"
        subtitle="Return to Our Product."
      >
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
            Our Product
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  if (serverProduct.paused) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Product Temporarily Unavailable"
        subtitle="This product is currently paused in the live catalogue."
      >
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-sm text-[#6B7280]">
            This product is currently paused and unavailable for ordering.
          </p>
          <Link
            href="/ambassador/showcase"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
            Our Product
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  const details =
    serverProduct.details && typeof serverProduct.details === "object"
      ? serverProduct.details
      : {};
  const name =
    typeof details.name === "string" && details.name.trim()
      ? details.name.trim()
      : serverProduct.id;
  const category =
    typeof details.category === "string" && details.category.trim()
      ? details.category.trim()
      : "Catalogue";
  const description =
    typeof details.description === "string" ? details.description.trim() : "";
  const img =
    typeof details.img === "string" && details.img.trim()
      ? details.img.trim()
      : "/images/catalogue/catalogue_showcase.jpg";
  const stock = Number(serverProduct.stock) || 0;
  const price = Number(serverProduct.price) || 0;

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title={name}
      subtitle={`${category} · Live Catalogue Details`}
    >
      <div className="space-y-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-sm text-[#6B7280]"
        >
          <Link
            href="/ambassador/showcase"
            className="font-semibold hover:text-[#FF5C35]"
          >
            Our Product
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#111827]">{name}</span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <section className="space-y-4 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F8F9FA]">
              <img
                src={img}
                alt={name}
                className="h-[320px] w-full object-contain sm:h-[420px]"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#FDF2F8] px-3 py-1 text-xs font-semibold text-[#DB2777]">
                {category}
              </span>
              <span className="font-mono text-xs text-[#6B7280]">
                SKU: {serverProduct.id}
              </span>
            </div>

            <div>
              <h2 className="font-headline text-3xl font-semibold leading-tight text-[#111827]">
                {name}
              </h2>
              <p className="mt-3 font-headline text-3xl font-bold text-[#111827] tabular-nums">
                {formatINR(price)}
              </p>
              <p
                className={`mt-2 text-sm font-semibold ${
                  stock > 0 ? "text-[#1E9E63]" : "text-[#FF5C35]"
                }`}
              >
                {stock > 0
                  ? `${stock} units available in live catalogue`
                  : "Currently out of stock"}
              </p>
            </div>

            {description && (
              <p className="text-base leading-relaxed text-[#6B7280]">
                {description}
              </p>
            )}

            <div className="rounded-xl border border-[#4F46E5]/20 bg-[#EEF2FF]/60 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#4F46E5]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Ambassador Presentation View
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                    Pricing and availability are loaded directly from the
                    published server catalogue.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap justify-between gap-3 border-t border-[#E5E7EB] pt-6">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Our
            Product
          </Link>
          <Link
            href="/ambassador/dashboard"
            className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            Back to Ambassador Dashboard
          </Link>
        </div>
      </div>
    </AmbassadorShell>
  );
}
