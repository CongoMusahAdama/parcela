import Link from "next/link";
import { ArrowUpRight, Quote, Wrench } from "lucide-react";
import { BrandMark } from "@/components/home/BrandMark";
import { WAYS_IN, wayInHref } from "@/lib/ways-in";

/**
 * Real customer reviews only. Add an entry here once a business has agreed to
 * be quoted; the reviews block stays hidden while this list is empty.
 */
type Review = { quote: string; name: string; business: string; city: string };
const REVIEWS: Review[] = [];

/**
 * Under the hero: every way a business can send us orders, one card each,
 * with how it works and the setup in a line. Reviews appear once there are real ones.
 */
export function TrustSection() {
  return (
    <section id="ways-in" aria-labelledby="ways-in-title" className="scroll-mt-20 border-b border-slate-900/5 bg-white">
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-9 sm:px-8 lg:pb-12 lg:pt-11">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <p
            id="ways-in-title"
            className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-forest"
          >
            Works with how you sell
          </p>
          <p className="font-body text-sm text-muted">Tap yours to see how it works.</p>
        </div>

        {/* Logo + name only; each opens a page explaining that way in. Phones: 2 per row. */}
        <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3">
          {WAYS_IN.map((way, index) => {
            const Icon = way.icon;
            return (
              <li
                key={way.slug}
                className={index === WAYS_IN.length - 1 ? "col-span-2 sm:col-span-1" : undefined}
              >
                <Link
                  href={wayInHref(way.slug)}
                  className="group flex h-16 items-center gap-2.5 rounded-2xl border border-slate-900/8 bg-white px-3.5 sm:px-4 transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-forest/30 hover:shadow-[0_10px_28px_rgb(19_63_62/0.1)]"
                >
                  {Icon && <Icon className="size-7 shrink-0 text-forest" strokeWidth={1.75} aria-hidden />}
                  {way.marks.map((mark) => (
                    <BrandMark
                      key={mark}
                      name={mark}
                      className={mark === "WooCommerce" ? "h-8 w-[5rem] sm:h-10 sm:w-[6.25rem]" : "size-6 sm:size-7"}
                    />
                  ))}
                  {way.label && (
                    <span className="font-display truncate text-[15px] font-medium tracking-tight text-ink sm:text-lg">
                      {way.label}
                    </span>
                  )}
                  <span className="sr-only">: how it works</span>
                  <ArrowUpRight className="ml-auto hidden size-4 shrink-0 text-slate-300 sm:block transition-colors group-hover:text-forest" />
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="font-body mt-6 flex items-center gap-2 text-sm text-ink/80 lg:mt-8">
          <Wrench className="size-4 shrink-0 text-forest" aria-hidden />
          Can&apos;t set it up yourself? The BigM team does it for you.
        </p>
      </div>

      {REVIEWS.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
          <div className="grid gap-4 md:grid-cols-3">
            {REVIEWS.map((review) => (
              <figure key={review.name} className="rounded-2xl bg-[#f3f8f2] p-6">
                <Quote className="size-6 text-forest" />
                <blockquote className="font-body mt-4 text-sm leading-relaxed text-ink">
                  {review.quote}
                </blockquote>
                <figcaption className="font-body mt-5 text-xs text-muted">
                  <span className="font-display block text-sm font-medium text-ink">{review.name}</span>
                  {review.business} · {review.city}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
