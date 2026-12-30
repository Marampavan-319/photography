"use client";

import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  Search,
  ChevronDown,
  Grid2X2,
  Heart,
  Home,
  LogOut,
  ShoppingBag,
  ShoppingCart,
  User,
} from "lucide-react";
import { CATEGORIES, PRODUCTS } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { UserAvatar } from "@/components/shared/UserAvatar";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    hydrated,
    sessionReady,
    isLoggedIn,
    profile,
    cartCount,
    wishlistCount,
    logout,
  } = useStore();

  const [catOpen, setCatOpen] = useState(false);
  const [profOpen, setProfOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const catRef = useRef<HTMLDivElement>(null);
  const profRef = useRef<HTMLDivElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: PointerEvent) {
      const target = e.target as Node;
      const clickedCategory = catRef.current?.contains(target) ?? false;
      if (!clickedCategory) {
        setCatOpen(false);
      }
      if (profRef.current && !profRef.current.contains(target)) {
        setProfOpen(false);
      }
      const clickedSearchToggle = searchToggleRef.current?.contains(target);
      const clickedSearchPanel = searchPanelRef.current?.contains(target) ?? false;
      if (!clickedSearchToggle && !clickedSearchPanel) {
        setSearchOpen(false);
        setCatOpen(false);
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    searchInputRef.current?.focus({ preventScroll: true });
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSearchOpen(false);
      setCatOpen(false);
      searchToggleRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", onEscape, true);
    return () => document.removeEventListener("keydown", onEscape, true);
  }, [searchOpen]);

  // Manufacturer and the remaining Ambassador portal pages use their own portal headers.
  if (pathname.startsWith("/manufacturer") || pathname.startsWith("/ambassador")) {
    return null;
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    setSearchOpen(false);
    setCatOpen(false);
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  }

  const searchResults = searchText.trim()
    ? PRODUCTS.filter((product) =>
        `${product.name} ${product.category} ${product.description}`
          .toLowerCase()
          .includes(searchText.trim().toLowerCase())
      ).slice(0, 5)
    : [];

  const isHome = pathname === "/";
  const isProducts = pathname.startsWith("/products");
  const isWishlist = pathname.startsWith("/wishlist");
  const isCart =
    pathname.startsWith("/cart") || pathname.startsWith("/checkout");

  return (
    <header className="sticky top-0 z-40 w-full min-w-0 bg-surface-container-lowest border-b-4 border-tertiary border-gold-frame">
      {/* Row 1: Mobile menu at left, logo, and compact account avatar */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
          <span className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-md bg-gradient-to-br from-primary to-secondary text-on-primary inline-flex items-center justify-center shadow-sm">
            <Camera className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="max-w-[112px] sm:max-w-none font-headline text-[13px] min-[390px]:text-sm sm:text-base md:text-lg font-semibold text-primary tracking-tight leading-[1.05]">
            <span className="block">Mindful</span>
            <span className="block">Photography</span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
          <Link href="/" className={`px-3.5 py-1.5 rounded-full font-label text-sm font-semibold transition-colors ${isHome ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>Home</Link>
          <Link href="/products" className={`px-3.5 py-1.5 rounded-full font-label text-sm font-semibold transition-colors ${isProducts ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>Products</Link>
          <Link href="/wishlist" className={`inline-flex items-center gap-1.5 font-label text-sm font-semibold transition-colors px-3 py-1.5 rounded-full ${isWishlist ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>
            <Heart className="w-4 h-4" aria-hidden="true" />
            <span>Wishlist</span>
            {sessionReady && hydrated && wishlistCount > 0 && <span className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${isWishlist ? "bg-tertiary text-on-tertiary" : "bg-primary-container text-primary"}`}>{wishlistCount}</span>}
          </Link>
          <Link href="/cart" className={`inline-flex items-center gap-1.5 font-label text-sm font-semibold transition-colors px-3 py-1.5 rounded-full ${isCart ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Cart</span>
            {sessionReady && hydrated && cartCount > 0 && <span className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${isCart ? "bg-tertiary text-on-tertiary" : "bg-primary text-on-primary"}`}>{cartCount}</span>}
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            ref={searchToggleRef}
            type="button"
            onClick={() => {
              setSearchOpen((open) => !open);
              setCatOpen(false);
              setProfOpen(false);
            }}
            aria-label={searchOpen ? "Close search" : "Open search"}
            aria-expanded={searchOpen}
            aria-controls="customer-navbar-search-panel"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-tertiary/70 text-primary shadow-sm transition-colors hover:bg-primary-container ${searchOpen ? "bg-primary-container" : "bg-surface-container-lowest"}`}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          {!sessionReady ? (
            <span
              role="status"
              aria-label="Restoring account session"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-tertiary/70 bg-surface"
            >
              <span aria-hidden="true" className="h-5 w-5 rounded-full bg-primary/10 motion-safe:animate-pulse" />
            </span>
          ) : hydrated && isLoggedIn ? (
            <div className="relative" ref={profRef}>
              <button
                type="button"
                onClick={() => {
                  setProfOpen((v) => !v);
                  setCatOpen(false);
                }}
                aria-label="Open account menu"
                aria-expanded={profOpen}
                aria-haspopup="true"
                className="inline-flex items-center justify-center rounded-full p-1 bg-surface border border-tertiary/70 text-primary hover:bg-primary-container transition-colors shadow-sm cursor-pointer"
              >
                <UserAvatar avatarUrl={profile.avatarUrl} name={profile.name} size="sm" />
              </button>
              <div
                aria-hidden={!profOpen}
                className={`absolute right-0 top-full mt-2 w-72 origin-top-right rounded-2xl border border-black/5 bg-white py-2 text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] z-50 transition-all duration-150 ease-out motion-reduce:transition-none ${profOpen ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0"}`}
              >
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5e8c8] text-[#6b3d52]">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{profile.name || "Customer"}</p>
                    <p className="text-xs text-gray-500">Your account</p>
                  </div>
                </div>
                <div className="mx-3 my-1 border-t border-gray-200" />
                <Link href="/profile?tab=details" onClick={() => setProfOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-100"><User className="h-4 w-4 text-gray-500" aria-hidden="true" /><span>Personal Details &amp; Addresses</span></Link>
                <Link href="/profile?tab=orders" onClick={() => setProfOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-100"><ShoppingBag className="h-4 w-4 text-gray-500" aria-hidden="true" /><span>Order History &amp; Tracking</span></Link>
                <Link href="/profile?tab=ambassador" onClick={() => setProfOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-100"><User className="h-4 w-4 text-gray-500" aria-hidden="true" /><span>Apply / Track Ambassador</span></Link>
                <Link href="/support#reviews" onClick={() => setProfOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-100"><Heart className="h-4 w-4 text-gray-500" aria-hidden="true" /><span>Reviews &amp; Ratings</span></Link>
                <Link href="/support#support" onClick={() => setProfOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-100"><Camera className="h-4 w-4 text-gray-500" aria-hidden="true" /><span>Customer Support</span></Link>
                <div className="mx-3 my-1 border-t border-gray-200" />
                <button type="button" onClick={() => { setProfOpen(false); logout(); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"><LogOut className="h-4 w-4" aria-hidden="true" /><span>Sign Out</span></button>
              </div>
            </div>
          ) : (
            <Link href="/customer/auth" className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-primary text-on-primary font-label text-xs sm:text-sm font-semibold hover:bg-secondary transition-colors shadow-sm">
              <User className="w-4 h-4" aria-hidden="true" />
              <span>Login</span>
            </Link>
          )}
        </div>
      </div>

      <div
        id="customer-navbar-search-panel"
        ref={searchPanelRef}
        hidden={!searchOpen}
        className="absolute inset-x-0 top-full z-40 w-full min-w-0 border-t border-[#E8D8A8] bg-[#FFFDF7] px-3 sm:px-4 md:px-8 py-2.5 shadow-[0_5px_16px_rgba(142,105,35,0.12)]"
      >
        <div className="w-full max-w-4xl mx-auto flex flex-row items-center gap-2 md:gap-3 min-w-0">
          <form
            id="customer-navbar-search"
            onSubmit={handleSearchSubmit}
            className="flex flex-1 min-w-0 w-auto"
          >
            <div className="relative w-full">
              <input name="product-search"
                ref={searchInputRef}
                type="search"
                aria-label="Search products"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search albums, frames, calendars..."
                className="w-full min-w-0 rounded-full border border-outline-variant bg-surface-container-lowest px-4 sm:px-5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {searchOpen && searchText.trim() && (
                <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-outline-variant bg-white text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] z-50">
                  {searchResults.length > 0 ? (
                    <>
                      <p className="px-4 pt-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Matching products</p>
                      {searchResults.map((product) => (
                        <Link key={product.id} href={"/products/" + product.id} onClick={() => { setSearchOpen(false); setSearchText(""); }} className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm hover:bg-gray-50">
                          <Image src={catalogueImageSrc(product.img, product.id)} alt={product.name} width={56} height={56} className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-lg object-cover bg-gray-100" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-gray-900">{product.name}</span>
                            <span className="block text-xs text-gray-500">{product.category}</span>
                          </span>
                        </Link>
                      ))}
                    </>
                  ) : (
                    <p className="px-4 py-4 text-sm text-gray-600">No matching products found.</p>
                  )}
                  <button type="submit" className="w-full border-t border-gray-100 px-4 py-3 text-left text-xs font-semibold text-primary hover:bg-gray-50">View all results for “{searchText.trim()}”</button>
                </div>
              )}
            </div>
          </form>

          <div className="flex relative shrink-0 w-auto justify-end" ref={catRef}>
            <button type="button" onClick={() => { setCatOpen((v) => !v); setProfOpen(false); }} aria-expanded={catOpen} aria-haspopup="true" className="inline-flex shrink-0 items-center gap-1 px-2.5 sm:px-4 py-2.5 rounded-full border border-tertiary bg-surface-container-lowest font-label text-[11px] sm:text-sm font-semibold text-primary hover:bg-primary-container transition-colors cursor-pointer shadow-sm">
              <span>Categories</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${catOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div aria-hidden={!catOpen} className={`absolute right-0 top-full mt-2 w-[min(18rem,calc(100vw-1.5rem))] max-h-[min(70vh,28rem)] overflow-y-auto origin-top-right rounded-2xl border border-black/5 bg-white py-2 text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] z-[80] transition-all duration-150 ease-out motion-reduce:transition-none ${catOpen ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0"}`}>
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5e8c8] text-[#6b3d52]"><Camera className="h-5 w-5" aria-hidden="true" /></span>
                <div><p className="text-sm font-semibold text-gray-900">Explore categories</p><p className="text-xs text-gray-500">Find the perfect photo product</p></div>
              </div>
              <div className="mx-3 my-1 border-t border-gray-200" />
              {CATEGORIES.map((cat) => (
                <Link key={cat.name} href={`/products?category=${encodeURIComponent(cat.name)}`} onClick={() => { setCatOpen(false); setSearchOpen(false); setSearchText(""); }} tabIndex={catOpen ? 0 : -1} className="block px-4 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-950">{cat.name}</Link>
              ))}
              <div className="mx-3 my-1 border-t border-gray-200" />
              <Link href="/products" onClick={() => { setCatOpen(false); setSearchOpen(false); setSearchText(""); }} tabIndex={catOpen ? 0 : -1} className="block px-4 py-2.5 text-sm font-semibold text-[#6b3d52] transition-colors hover:bg-gray-100">View all products</Link>
            </div>
          </div>

        </div>
      </div>

      <nav aria-label="Mobile navigation" className="customer-mobile-bottom-nav fixed inset-x-0 bottom-0 z-[70] grid grid-cols-4 border-t border-tertiary/70 bg-surface-container-lowest/95 shadow-[0_-8px_24px_rgba(84,22,56,0.10)] backdrop-blur-lg lg:hidden">
        <Link href="/" aria-current={isHome ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${isHome ? "text-primary" : "text-on-surface-variant"}`}>
          <Home className={`h-5 w-5 ${isHome ? "fill-primary/10" : ""}`} aria-hidden="true" />
          <span className="text-[11px] font-semibold">Home</span>
        </Link>
        <Link href="/products" aria-current={isProducts ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${isProducts ? "text-primary" : "text-on-surface-variant"}`}>
          <Grid2X2 className="h-5 w-5" aria-hidden="true" />
          <span className="text-[11px] font-semibold">Products</span>
        </Link>
        <Link href="/cart" aria-current={isCart ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${isCart ? "text-primary" : "text-on-surface-variant"}`}>
          <span className="relative"><ShoppingCart className="h-5 w-5" aria-hidden="true" />{sessionReady && hydrated && cartCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-on-primary">{cartCount}</span>}</span>
          <span className="text-[11px] font-semibold">Cart</span>
        </Link>
        <Link href="/wishlist" aria-current={isWishlist ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 py-1.5 transition-colors ${isWishlist ? "text-primary" : "text-on-surface-variant"}`}>
          <span className="relative"><Heart className="h-5 w-5" aria-hidden="true" />{sessionReady && hydrated && wishlistCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-on-primary">{wishlistCount}</span>}</span>
          <span className="text-[11px] font-semibold">Favorite</span>
        </Link>
      </nav>
    </header>
  );
}
