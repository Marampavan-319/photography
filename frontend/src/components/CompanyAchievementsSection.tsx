import React from "react";
import { Star } from "lucide-react";

const ACHIEVEMENTS = [
  {
    id: "years-experience",
    value: "15+",
    label: "Years of Craft",
  },
  {
    id: "trusted-printing",
    icon: true,
    label: "Trusted Quality",
  },
  {
    id: "campus-delivery",
    value: "24–72h",
    label: "Campus Delivery",
  },
] as const;

export function CompanyAchievementsSection() {
  return (
    <section
      aria-label="Company highlights"
      className="bg-surface px-4 py-6 sm:py-8"
    >
      <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-outline-variant/80 bg-surface-container-lowest shadow-sm">
        <div className="grid grid-cols-3 divide-x divide-outline-variant/70">
          {ACHIEVEMENTS.map((item) => (
            <div
              key={item.id}
              className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-1.5 py-4 text-center sm:flex-row sm:gap-3 sm:px-5 sm:py-5"
            >
              {item.icon ? (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-tertiary sm:h-9 sm:w-9">
                  <Star
                    className="h-4 w-4 fill-tertiary sm:h-[18px] sm:w-[18px]"
                    aria-hidden="true"
                  />
                </span>
              ) : (
                <span className="whitespace-nowrap font-headline text-lg font-semibold leading-none text-primary tabular-nums sm:text-2xl">
                  {item.value}
                </span>
              )}
              <span className="text-[10px] font-semibold leading-tight tracking-wide text-on-surface-variant sm:text-xs sm:tracking-normal">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
