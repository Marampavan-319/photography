import React from "react";
import { Star } from "lucide-react";

const ACHIEVEMENTS = [
  {
    id: "years-excellence",
    badge: "15",
    isIcon: false,
    title: "Years of Excellence",
    description: "Over a decade of trusted printing, one memory at a time.",
  },
  {
    id: "trusted-printing",
    badge: "Star",
    isIcon: true,
    title: "Most Trusted Printing Excellence",
    description: "An award-winning title held for over a decade.",
  },
  {
    id: "campus-delivery",
    badge: "24–72h",
    isIcon: false,
    title: "Delivery in 24 to 72 hours",
    description: "At your campus, with a professional team behind every order.",
  },
] as const;

export function CompanyAchievementsSection() {
  return (
    <section
      aria-label="Company Achievements"
      className="bg-surface border-b border-outline-variant py-10 sm:py-12"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {ACHIEVEMENTS.map((item) => (
            <article
              key={item.id}
              className="min-w-0 h-full bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col gap-3"
            >
              <div className="h-12 flex items-center">
                {item.isIcon ? (
                  <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary-container text-tertiary">
                    <Star
                      className="w-6 h-6 fill-tertiary text-tertiary"
                      aria-hidden="true"
                    />
                  </span>
                ) : (
                  <span className="font-headline text-4xl font-bold text-primary tabular-nums whitespace-nowrap leading-none">
                    {item.badge}
                  </span>
                )}
              </div>

              <div className="min-w-0 pt-2 border-t border-outline-variant/60">
                <h2 className="font-headline text-lg sm:text-xl font-semibold text-primary leading-snug">
                  {item.title}
                </h2>
                <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
