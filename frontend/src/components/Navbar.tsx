"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  ChevronDown,
  Heart,
  LogOut,
  Menu,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { CATEGORIES, PRODUCTS } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { UserAvatar } from "@/components/UserAvatar";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    hydrated,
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
  const [mobileOpen, setMobileOpen] = useState(false);

  const catRef = useRef<HTMLDivElement>(null);
  const profRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    function handleOutside(e: PointerEvent) {
      const target = e.target as Node;
      if (catRef.current && !catRef.current.contains(target)) {
        setCatOpen(false);
      }
      if (profRef.current && !profRef.current.contains(target)) {
        setProfOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, []);

  // Manufacturer and the remaining Ambassador portal pages use their own portal headers.
  if (pathname.startsWith("/manufacturer") || pathname.startsWith("/ambassador")) {
    return null;
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    setSearchOpen(false);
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
  const isSupport = pathname.startsWith("/support");

  return (
    <header className="sticky top-0 z-40 w-full min-w-0 bg-surface-container-lowest border-b-4 border-tertiary border-gold-frame">
      {/* Row 1: Mobile menu at left, logo, and compact account avatar */}
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <button type="button" onClick={() => setMobileOpen((v) => !v)} aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-expanded={mobileOpen} className="lg:hidden w-10 h-10 shrink-0 rounded-md border border-tertiary text-primary inline-flex items-center justify-center hover:bg-primary-container cursor-pointer">
          {mobileOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
        </button>
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
          <span className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-md bg-gradient-to-br from-primary to-secondary text-on-primary inline-flex items-center justify-center shadow-sm">
            <Camera className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="font-headline text-[15px] min-[390px]:text-base sm:text-xl font-semibold text-primary tracking-tight leading-tight whitespace-nowrap">
            Mindful Photography
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
          <Link href="/" className={`px-3.5 py-1.5 rounded-full font-label text-sm font-semibold transition-colors ${isHome ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>Home</Link>
          <Link href="/products" className={`px-3.5 py-1.5 rounded-full font-label text-sm font-semibold transition-colors ${isProducts ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>Products</Link>
          <Link href="/wishlist" className={`inline-flex items-center gap-1.5 font-label text-sm font-semibold transition-colors px-3 py-1.5 rounded-full ${isWishlist ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>
            <Heart className="w-4 h-4" aria-hidden="true" />
            <span>Wishlist</span>
            {hydrated && wishlistCount > 0 && <span className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${isWishlist ? "bg-tertiary text-on-tertiary" : "bg-primary-container text-primary"}`}>{wishlistCount}</span>}
          </Link>
          <Link href="/cart" className={`inline-flex items-center gap-1.5 font-label text-sm font-semibold transition-colors px-3 py-1.5 rounded-full ${isCart ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}>
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Cart</span>
            {hydrated && cartCount > 0 && <span className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${isCart ? "bg-tertiary text-on-tertiary" : "bg-primary text-on-primary"}`}>{cartCount}</span>}
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {hydrated && isLoggedIn ? (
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

      <div className="w-full min-w-0 border-t border-outline-variant bg-surface px-3 sm:px-4 md:px-8 py-2.5">
        <div className="w-full max-w-4xl mx-auto flex items-center gap-1.5 sm:gap-3 min-w-0">
          <form ref={searchRef} onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
            <div className="relative w-full">
              <input
                type="search"
                aria-label="Search products"
                value={searchText}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearchOpen(false);
                }}
                placeholder="Search albums, frames, cotton prints..."
                className="w-full min-w-0 rounded-full border border-outline-variant bg-surface-container-lowest px-4 sm:px-5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {searchOpen && searchText.trim() && (
                <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-outline-variant bg-white text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] z-50">
                  {searchResults.length > 0 ? (
                    <>
                      <p className="px-4 pt-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Matching products</p>
                      {searchResults.map((product) => (
                        <Link key={product.id} href={"/products/" + product.id} onClick={() => { setSearchOpen(false); setSearchText(""); }} className="flex items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-sm hover:bg-gray-50">
                          <Image src={product.img} alt={product.name} width={56} height={56} className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-lg object-cover bg-gray-100" />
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

          <div className="relative shrink-0" ref={catRef}>
            <button type="button" onClick={() => { setCatOpen((v) => !v); setProfOpen(false); setSearchOpen(false); }} aria-expanded={catOpen} className="inline-flex shrink-0 items-center gap-1 px-2.5 sm:px-4 py-2.5 rounded-full border border-tertiary bg-surface-container-lowest font-label text-[11px] sm:text-sm font-semibold text-primary hover:bg-primary-container transition-colors cursor-pointer shadow-sm">
              <span>Categories</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${catOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div aria-hidden={!catOpen} className={`absolute right-0 top-full mt-2 w-72 origin-top-right rounded-2xl border border-black/5 bg-white py-2 text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.16)] z-50 transition-all duration-150 ease-out motion-reduce:transition-none ${catOpen ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0"}`}>
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5e8c8] text-[#6b3d52]"><Camera className="h-5 w-5" aria-hidden="true" /></span>
                <div><p className="text-sm font-semibold text-gray-900">Explore categories</p><p className="text-xs text-gray-500">Find the perfect photo product</p></div>
              </div>
              <div className="mx-3 my-1 border-t border-gray-200" />
              {CATEGORIES.map((cat) => (
                <Link key={cat.name} href={`/products?category=${encodeURIComponent(cat.name)}`} onClick={() => setCatOpen(false)} tabIndex={catOpen ? 0 : -1} className="block px-4 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-950">{cat.name}</Link>
              ))}
              <div className="mx-3 my-1 border-t border-gray-200" />
              <Link href="/products" onClick={() => setCatOpen(false)} tabIndex={catOpen ? 0 : -1} className="block px-4 py-2.5 text-sm font-semibold text-[#6b3d52] transition-colors hover:bg-gray-100">View all products</Link>
            </div>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[60]" role="presentation">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/45"
          />
          <aside
            id="customer-mobile-sidebar"
            aria-label="Customer navigation"
            className="absolute left-0 top-0 flex h-full w-[min(84vw,340px)] flex-col overflow-y-auto border-r border-tertiary/60 bg-surface-container-lowest shadow-2xl animate-in slide-in-from-left duration-200"
          >
            <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-secondary text-on-primary">
                  <Camera className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-headline text-base font-semibold text-primary">Mindful Photography</p>
                  <p className="text-xs text-on-surface-variant">Customer menu</p>
                </div>
              </div>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-full p-2 text-on-surface-variant hover:bg-primary-container">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {hydrated && isLoggedIn && (
              <div className="mx-4 mt-4 flex items-center gap-3 rounded-xl bg-primary-container/70 p-3">
                <UserAvatar avatarUrl={profile.avatarUrl} name={profile.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface">{profile.name || "Customer"}</p>
                  <p className="text-xs text-on-surface-variant">Signed in</p>
                </div>
              </div>
            )}

            <nav className="flex-1 space-y-1 px-3 py-4">
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-on-surface-variant">Browse</p>
              <Link href="/" onClick={() => setMobileOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isHome ? "bg-primary text-on-primary" : "text-on-surface hover:bg-primary-container"}`}><Camera className="h-4 w-4" aria-hidden="true" />Home</Link>
              <Link href="/products" onClick={() => setMobileOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isProducts ? "bg-primary text-on-primary" : "text-on-surface hover:bg-primary-container"}`}><ShoppingBag className="h-4 w-4" aria-hidden="true" />Products</Link>
              <Link href="/wishlist" onClick={() => setMobileOpen(false)} className={`flex items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isWishlist ? "bg-primary text-on-primary" : "text-on-surface hover:bg-primary-container"}`}><span className="flex items-center gap-3"><Heart className="h-4 w-4" aria-hidden="true" />Wishlist</span><span className="text-xs">{hydrated ? wishlistCount : 0}</span></Link>
              <Link href="/cart" onClick={() => setMobileOpen(false)} className={`flex items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isCart ? "bg-primary text-on-primary" : "text-on-surface hover:bg-primary-container"}`}><span className="flex items-center gap-3"><ShoppingBag className="h-4 w-4" aria-hidden="true" />Cart</span><span className="text-xs">{hydrated ? cartCount : 0}</span></Link>
              <Link href="/support" onClick={() => setMobileOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isSupport ? "bg-primary text-on-primary" : "text-on-surface hover:bg-primary-container"}`}><Heart className="h-4 w-4" aria-hidden="true" />Reviews &amp; Support</Link>

              <div className="my-3 border-t border-outline-variant" />
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-on-surface-variant">Account</p>
              {hydrated && isLoggedIn ? (
                <>
                  <Link href="/profile?tab=details" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-on-surface hover:bg-primary-container"><User className="h-4 w-4" aria-hidden="true" />Personal Details &amp; Addresses</Link>
                  <Link href="/profile?tab=orders" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-on-surface hover:bg-primary-container"><ShoppingBag className="h-4 w-4" aria-hidden="true" />Order History &amp; Tracking</Link>
                  <Link href="/profile?tab=ambassador" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-on-surface hover:bg-primary-container"><User className="h-4 w-4" aria-hidden="true" />Apply / Track Ambassador</Link>
                  <button type="button" onClick={() => { setMobileOpen(false); logout(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" aria-hidden="true" />Sign Out</button>
                </>
              ) : (
                <Link href="/customer/auth" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-primary hover:bg-primary-container"><User className="h-4 w-4" aria-hidden="true" />Login / Register</Link>
              )}
            </nav>
            <div className="border-t border-outline-variant px-5 py-4 text-xs text-on-surface-variant">Preserve your moments with Mindful Photography.</div>
          </aside>
        </div>
      )}
    </header>
  );
}
