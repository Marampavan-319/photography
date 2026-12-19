import React from "react";
import { Star } from "lucide-react";

const ACHIEVEMENTS = [
  {
    id: "years-experience",
    value: "15+",
    label: "Years of Craft",
    description: "Over a decade of trusted printing, one memory at a time.",
  },
  {
    id: "trusted-printing",
    icon: true,
    label: "Trusted Quality",
    description: "An award-winning title held for over a decade.",
  },
  {
    id: "campus-delivery",
    value: "24–72h",
    label: "Campus Delivery",
    description: "At your campus, with a professional team behind every order.",
  },
] as const;

export function CompanyAchievementsSection() {
  return (
    <section
      aria-label="Company highlights"
      className="bg-surface px-4 py-5 sm:py-7 lg:px-8 lg:py-10 xl:py-12"
    >
      <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-outline-variant/80 bg-surface-container-lowest shadow-sm lg:rounded-3xl">
        <div className="grid grid-cols-3 divide-x divide-outline-variant/70">
          {ACHIEVEMENTS.map((item) => (
            <article
              key={item.id}
              className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-1.5 py-4 text-center sm:gap-2 sm:px-4 sm:py-5 lg:items-start lg:gap-3 lg:px-7 lg:py-8 lg:text-left xl:px-10 xl:py-10 max-md:gap-1 max-md:px-1 max-md:py-3"
            >
              <div className="flex min-h-7 items-center justify-center lg:min-h-12 lg:justify-start max-md:min-h-7">
                {item.icon ? (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-tertiary sm:h-9 sm:w-9 lg:h-12 lg:w-12 xl:h-14 xl:w-14 max-md:h-7 max-md:w-7">
                    <Star
                      className="h-4 w-4 fill-tertiary sm:h-[18px] sm:w-[18px] lg:h-6 lg:w-6 xl:h-7 xl:w-7 max-md:h-4 max-md:w-4"
                      aria-hidden="true"
                    />
                  </span>
                ) : (
                  <span className="whitespace-nowrap font-headline text-lg font-semibold leading-none text-primary tabular-nums sm:text-2xl lg:text-4xl lg:font-bold xl:text-5xl max-md:text-[clamp(1rem,4.5vw,1.35rem)]">
                    {item.value}
                  </span>
                )}
              </div>

              <div className="min-w-0 w-full lg:border-t lg:border-outline-variant/60 lg:pt-4 xl:pt-5 max-md:flex max-md:min-h-[3.25rem] max-md:items-center max-md:justify-center max-md:border-t max-md:border-outline-variant/60 max-md:pt-2">
                <h2 className="text-[10px] font-semibold leading-tight tracking-wide text-on-surface-variant sm:text-xs sm:tracking-normal lg:text-base lg:font-semibold lg:leading-snug lg:text-primary xl:text-xl max-md:w-full max-md:px-0.5 max-md:break-words max-md:text-center max-md:text-[clamp(0.625rem,2.15vw,0.75rem)] max-md:leading-[1.15] max-md:tracking-tight max-md:text-balance">
                  {item.label}
                </h2>
                <p className="mt-2 hidden text-sm leading-relaxed text-on-surface-variant lg:block xl:mt-2.5 xl:text-base">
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
