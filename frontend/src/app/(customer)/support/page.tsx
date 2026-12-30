"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  MessageSquareHeart,
  Send,
  Star,
} from "lucide-react";
import { PRODUCTS } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";

const FAQS = [
  {
    q: "What photo resolution do you recommend for archival prints and albums?",
    a: "We recommend 300 DPI JPEG or PNG files in sRGB color profile for crisp detail across all cotton rag prints and layflat album spreads.",
  },
  {
    q: "How long does production take at your Bengaluru studio?",
    a: "Archival cotton prints ship within 48 hours. Solid walnut frames take 3–4 business days, and hand-bound mulberry silk wedding albums take 5–7 business days.",
  },
  {
    q: "Can I add custom foil monogramming to wedding albums?",
    a: "Yes! Both the Royal Ivory Silk Wedding Album and Velvet Burgundy Bridal Keepsake include optional champagne gold-foil couple monogramming on the product details page.",
  },
  {
    q: "What happens if my frame or album is damaged during transit?",
    a: "All orders ship with insured archival packaging. If anything arrives damaged, our Bengaluru studio provides a complimentary reprint or frame replacement within 7 days of delivery.",
  },
  {
    q: "How do I track my order through production and dispatch?",
    a: "Visit My Profile → Order History & Tracking to view your order across all 9 studio milestones from Order Placed through Delivered.",
  },
];

export default function ReviewsAndSupportPage() {
  const {
    hydrated,isLoggedIn,customerDataStatus,loadCustomerResource,
    profile,
    reviews,
    tickets,
    addReview,
    addSupportTicket,
  } = useStore();

  // Review form state
  const [filterProductId, setFilterProductId] = useState<string>("All");
  const [revProdId, setRevProdId] = useState<string>(PRODUCTS[0].id);
  const [revAuthor, setRevAuthor] = useState<string>("");
  const [revRating, setRevRating] = useState<number>(5);
  const [revText, setRevText] = useState<string>("");
  const [revSubmitted, setRevSubmitted] = useState(false);
  const [reviewError,setReviewError]=useState("");
  const [reviewSubmitting,setReviewSubmitting]=useState(false);

  // Support form state
  const [supName, setSupName] = useState(profile.name);
  const [supEmail, setSupEmail] = useState(profile.email);
  const [supSubject, setSupSubject] = useState("");
  const [supOrderId, setSupOrderId] = useState("");
  const [supMsg, setSupMsg] = useState("");
  const [supError, setSupError] = useState("");
  const [supTicketId, setSupTicketId] = useState<string | null>(null);

  // FAQ accordion state
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const visibleReviews =
    filterProductId === "All"
      ? reviews
      : reviews.filter((r) => r.productId === filterProductId);

  const avgRating =
    visibleReviews.length > 0
      ? (visibleReviews.reduce((sum, r) => sum + r.rating, 0) / visibleReviews.length).toFixed(1)
      : null;

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!revText.trim()||reviewSubmitting) return;
    setReviewError("");setReviewSubmitting(true);
    const prod = PRODUCTS.find((p) => p.id === revProdId) ?? PRODUCTS[0];
    try { await addReview({
      productId: prod.id,
      productName: prod.name,
      author: revAuthor.trim() || profile.name,
      city: profile.city.split(",")[0] || "Bengaluru",
      rating: revRating,
      comment: revText.trim(),
    });
    setRevText("");
    setRevAuthor("");
    setRevSubmitted(true);
    }catch(e){setReviewError((e as Error).message||"Review could not be saved. Please retry.");}finally{setReviewSubmitting(false);}
  }

  async function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSupError("");
    setSupTicketId(null);

    if (supName.trim().length < 2) {
      setSupError("Please enter your name.");
      return;
    }
    if (!supEmail.includes("@")) {
      setSupError("Please enter a valid email address.");
      return;
    }
    if (supSubject.trim().length < 3) {
      setSupError("Please enter a subject for your inquiry.");
      return;
    }
    if (supMsg.trim().length < 8) {
      setSupError("Please describe how our studio can assist you.");
      return;
    }

    try { const ticket = await addSupportTicket({
      name: supName,
      email: supEmail,
      subject: supSubject,
      orderId: supOrderId,
      message: supMsg,
    });
    setSupTicketId(ticket.id);
    setSupSubject("");
    setSupOrderId("");
    setSupMsg(""); } catch(e){setSupError((e as Error).message);}
  }

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-12 flex flex-col gap-12">
      {/* Section 1: Verified Customer Reviews & Submit Review */}
      <section id="reviews" aria-labelledby="reviewsHeading" className="scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
              Verified Studio Feedback
            </p>
            <h1
              id="reviewsHeading"
              className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1"
            >
              Reviews &amp; Ratings
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
              <Star
                className="w-4 h-4 fill-tertiary text-tertiary"
                aria-hidden="true"
              />
              <span className="tabular-nums">{avgRating ? avgRating + " / 5.0" : "No ratings yet"}</span>
              <span className="text-on-surface-variant">
                ({hydrated ? visibleReviews.length : 0} reviews)
              </span>
            </div>

            <select name="review-product-filter"
              value={filterProductId}
              onChange={(e) => setFilterProductId(e.target.value)}
              aria-label="Filter reviews by product"
              className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-1.5 text-xs font-semibold text-primary"
            >
              <option value="All">All Studio Products</option>
              {PRODUCTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Reviews List */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {visibleReviews.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-8 text-center text-sm text-on-surface-variant">
                No reviews for this product yet. Share your experience on the
                right!
              </div>
            ) : (
              visibleReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="font-label text-sm font-semibold text-primary">
                      {rev.author} ·{" "}
                      <span className="text-secondary">{rev.productName}</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold tabular-nums">
                      {rev.rating.toFixed(1)} ★
                    </span>
                  </div>
                  <p className="text-sm text-on-surface leading-relaxed">
                    “{rev.comment}”
                  </p>
                  <p className="text-xs text-on-surface-variant mt-2">
                    {rev.date}
                    {rev.city ? ` · ${rev.city}` : ""} · {rev.verified ? "Verified Studio Order" : "Customer Review"}
                  </p>
                </article>
              ))
            )}
          </div>

          {/* Submit a Review Form */}
          <div className="lg:col-span-5 bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquareHeart
                className="w-5 h-5 text-primary"
                aria-hidden="true"
              />
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Share Your Experience
              </h2>
            </div>

            <form
              onSubmit={handleReviewSubmit}
              className="flex flex-col gap-3.5"
            >
              <div>
                <label
                  htmlFor="revProd"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Product
                </label>
                <select
                  id="revProd"
                  value={revProdId}
                  onChange={(e) => setRevProdId(e.target.value)}
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                >
                  {PRODUCTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="revAuthor"
                    className="block font-label text-xs font-semibold text-primary mb-1"
                  >
                    Your Name
                  </label>
                  <input
                    id="revAuthor"
                    type="text"
                    value={revAuthor}
                    onChange={(e) => setRevAuthor(e.target.value)}
                    placeholder={profile.name}
                    className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label
                    htmlFor="revRating"
                    className="block font-label text-xs font-semibold text-primary mb-1"
                  >
                    Rating
                  </label>
                  <select
                    id="revRating"
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                  >
                    <option value={5}>5 Stars — Exceptional</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Satisfactory</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="revText"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Your Review
                </label>
                <textarea
                  id="revText"
                  rows={3}
                  required
                  value={revText}
                  onChange={(e) => {
                    setRevText(e.target.value);
                    setRevSubmitted(false);
                  }}
                  placeholder="Tell us about print quality, framing, and packaging..."
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>

              <button
                type="submit"
                className="mt-1 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
              >
                Submit Review
              </button>

              {reviewError&&<p role="alert" className="text-sm text-error">{reviewError}</p>}
            {revSubmitted && (
                <p className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-primary">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Thank you! Your review is now live above.</span>
                </p>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Section 2: Customer Support & FAQ */}
      <section
        id="support"
        aria-labelledby="supportHeading"
        className="pt-12 border-t border-outline-variant scroll-mt-24"
      >
        <div className="mb-6">
          <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
            Concierge Assistance
          </p>
          <h2
            id="supportHeading"
            className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1"
          >
            Customer Support
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Form */}
          <form
            onSubmit={handleSupportSubmit}
            className="lg:col-span-7 bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm flex flex-col gap-4"
          >
            <h3 className="font-headline text-2xl font-semibold text-primary">
              Send Us a Message
            </h3>

            {supError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
              >
                {supError}
              </div>
            )}

            {supTicketId && (
              <div className="p-3.5 rounded-lg bg-primary-container border border-tertiary text-xs font-semibold text-primary flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Support Ticket #{supTicketId} received. Studio Care will reply
                  within 4 hours.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="supName"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Name
                </label>
                <input
                  id="supName"
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Ananya Sharma"
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="supEmail"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Email
                </label>
                <input
                  id="supEmail"
                  type="email"
                  required
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="ananya.sharma@example.in"
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="supSubject"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Subject
                </label>
                <input
                  id="supSubject"
                  type="text"
                  required
                  value={supSubject}
                  onChange={(e) => setSupSubject(e.target.value)}
                  placeholder="Custom album sizing or order update"
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="supOrder"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Order ID (Optional)
                </label>
                <input
                  id="supOrder"
                  type="text"
                  value={supOrderId}
                  onChange={(e) => setSupOrderId(e.target.value)}
                  placeholder="MP-2026-8410"
                  className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="supMsg"
                className="block font-label text-xs font-semibold text-primary mb-1"
              >
                Message
              </label>
              <textarea
                id="supMsg"
                rows={4}
                required
                value={supMsg}
                onChange={(e) => setSupMsg(e.target.value)}
                placeholder="Questions about custom sizing, photo resolution, or delivery..."
                className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
            </div>

            <div className="flex items-center gap-4">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold hover:opacity-95 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Submit Support Request</span>
              </button>
            </div>

            {isLoggedIn&&customerDataStatus.tickets!=="ready"&&<p className="text-xs text-on-surface-variant" role="status">{customerDataStatus.tickets==="error"?<>Could not load support requests. <button type="button" className="underline" onClick={()=>void loadCustomerResource("tickets").catch(()=>{})}>Retry</button></>:"Loading support requests..."}</p>}
            {hydrated && tickets.length > 0 && (
              <div className="mt-4 pt-4 border-t border-outline-variant">
                <p className="font-label text-xs font-semibold text-primary mb-2">
                  Recent Support Requests ({tickets.length})
                </p>
                <div className="flex flex-col gap-2">
                  {tickets.slice(0, 3).map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-lg bg-surface border border-outline-variant text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-semibold text-primary">
                          #{t.id}
                        </span>{" "}
                        · {t.subject}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-semibold">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Studio Desk + Interactive FAQ Accordion */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <div className="bg-primary-container/60 rounded-xl border border-outline-variant p-6">
              <h3 className="font-headline text-xl font-semibold text-primary mb-2">
                Bengaluru Studio Desk
              </h3>
              <p className="text-sm text-on-surface-variant">
                Monday – Saturday · 9:30 AM to 6:30 PM IST
              </p>
              <p className="text-sm text-primary mt-2 font-label font-semibold">
                care@mindfulphoto.in · +91 80 4123 7890
              </p>
              <p className="text-xs text-on-surface-variant mt-1">
                100 Feet Road, Indiranagar, Bengaluru 560008
              </p>
            </div>

            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm">
              <h3 className="font-headline text-xl font-semibold text-primary mb-3">
                Frequently Asked Questions
              </h3>
              <div className="flex flex-col divide-y divide-outline-variant">
                {FAQS.map((faq, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={faq.q} className="py-3 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                        className="w-full text-left flex items-center justify-between gap-2 font-label text-sm font-semibold text-primary cursor-pointer"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="text-xs text-on-surface-variant mt-2 leading-relaxed">
                          {faq.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
