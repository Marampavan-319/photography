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
  const isPavanBranch = process.env.NEXT_PUBLIC_DEPLOYMENT_BRANCH === "pavan";

  return (
    <section
      aria-label="Company highlights"
      className={`bg-surface px-4 py-5 sm:py-7 lg:px-8 ${isPavanBranch ? "lg:py-[1.3125rem] xl:py-[1.575rem]" : "lg:py-10 xl:py-12"}`}
    >
      <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-outline-variant/80 bg-surface-container-lowest shadow-sm lg:rounded-3xl">
        <div className="grid grid-cols-3 divide-x divide-outline-variant/70">
          {ACHIEVEMENTS.map((item) => (
            <article
              key={item.id}
              className={`flex min-w-0 flex-col items-center justify-center gap-1.5 px-1.5 py-4 text-center sm:gap-2 sm:px-4 sm:py-5 lg:items-start lg:gap-3 lg:px-7 lg:py-8 lg:text-left xl:px-10 xl:py-10 max-md:gap-1 max-md:px-1 max-md:py-2 ${isPavanBranch ? "lg:gap-[0.35rem] lg:px-4 lg:py-[1.05rem] xl:px-5 xl:py-[1.3125rem]" : ""}`}
            >
              <div className={`flex min-h-7 items-center justify-center lg:min-h-12 lg:justify-start max-md:min-h-6 ${isPavanBranch ? "lg:min-h-7" : ""}`}>
                {"icon" in item && item.icon ? (
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-tertiary sm:h-9 sm:w-9 lg:h-12 lg:w-12 xl:h-14 xl:w-14 max-md:h-6 max-md:w-6 ${isPavanBranch ? "lg:h-7 lg:w-7 xl:h-8 xl:w-8" : ""}`}>
                    <Star
                      className={`h-4 w-4 fill-tertiary sm:h-[18px] sm:w-[18px] lg:h-6 lg:w-6 xl:h-7 xl:w-7 max-md:h-3.5 max-md:w-3.5 ${isPavanBranch ? "lg:h-4 lg:w-4 xl:h-[18px] xl:w-[18px]" : ""}`}
                      aria-hidden="true"
                    />
                  </span>
                ) : (
                  <span className={`whitespace-nowrap font-headline text-lg font-semibold leading-none text-primary tabular-nums sm:text-2xl lg:text-4xl lg:font-bold xl:text-5xl max-md:text-[14px] ${isPavanBranch ? "lg:text-2xl xl:text-3xl" : ""}`}>
                    {"value" in item ? item.value : ""}
                  </span>
                )}
              </div>

              <div className={`min-w-0 w-full lg:border-t lg:border-outline-variant/60 lg:pt-4 xl:pt-5 max-md:flex max-md:min-h-[2.25rem] max-md:items-center max-md:justify-center max-md:border-t max-md:border-outline-variant/60 max-md:pt-1.5 ${isPavanBranch ? "lg:pt-[0.525rem] xl:pt-[0.7rem]" : ""}`}>
                <h2 className={`company-achievements-label text-[10px] font-semibold leading-tight tracking-wide text-on-surface-variant sm:text-xs sm:tracking-normal lg:text-base lg:font-semibold lg:leading-snug lg:text-primary xl:text-xl max-md:line-clamp-2 max-md:w-full max-md:px-0.5 max-md:whitespace-normal max-md:text-center max-md:text-[18px] max-md:leading-[1.15] max-md:tracking-normal max-md:[overflow-wrap:normal] max-md:[word-break:normal] max-md:[hyphens:none] ${isPavanBranch ? "lg:text-[15px] xl:text-lg" : ""}`}>
                  {item.label}
                </h2>
                <p className={`mt-2 hidden text-sm leading-relaxed text-on-surface-variant lg:block xl:mt-2.5 xl:text-base ${isPavanBranch ? "lg:mt-1 lg:leading-snug xl:mt-1.5" : ""}`}>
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
