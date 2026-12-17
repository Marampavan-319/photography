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
    label: "Trusted Printing",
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
      className="border-b border-outline-variant bg-surface py-4 sm:py-5"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-y-4 px-4 sm:grid-cols-3 sm:divide-x sm:divide-outline-variant sm:px-8">
        {ACHIEVEMENTS.map((item, index) => (
          <div
            key={item.id}
            className={`flex min-w-0 items-center justify-center gap-2 px-2 text-center sm:px-4 ${index === 2 ? "col-span-2 sm:col-span-1" : ""}`}
          >
            {item.icon ? (
              <Star
                className="h-4 w-4 shrink-0 fill-tertiary text-tertiary"
                aria-hidden="true"
              />
            ) : (
              <span className="whitespace-nowrap font-headline text-lg font-semibold leading-none text-primary tabular-nums sm:text-xl">
                {item.value}
              </span>
            )}
            <span className="text-xs font-medium leading-tight text-on-surface-variant sm:text-sm">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
