import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Bike, Check, MessageCircle, Wrench } from "lucide-react";
import { BrandMark } from "@/components/home/BrandMark";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { BOOKING_PATH, WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { WAYS_IN, wayInHref } from "@/lib/ways-in";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return WAYS_IN.map((way) => ({ slug: way.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const way = WAYS_IN.find((w) => w.slug === slug);
  if (!way) return {};
  return { title: `${way.title} · Parcela`, description: way.intro };
}

/** One way a business sends orders to Parcela: what it is, three steps, setup, and a call to action. */
export default async function WayInPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const way = WAYS_IN.find((w) => w.slug === slug);
  if (!way) notFound();

  const Icon = way.icon;
  const setupHref = whatsappLink(`Hello Parcela, I'd like to set up: ${way.title}.`);
  const others = WAYS_IN.filter((w) => w.slug !== way.slug);

  return (
    <div className="landing-site min-h-dvh bg-white text-foreground">
      <LandingNavbar bookingHref={BOOKING_PATH} sectionBase="/" />

      <header className="bg-ink pb-14 pt-28 text-white sm:pb-20 sm:pt-36">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Link
            href="/#ways-in"
            className="font-body inline-flex items-center gap-1.5 text-sm text-white/60 transition-colors hover:text-leaf"
          >
            <ArrowLeft className="size-4" /> All ways to send us orders
          </Link>

          <div className="mt-8 flex items-center gap-3">
            <span className="flex h-14 items-center gap-2.5 rounded-2xl bg-white px-4">
              {Icon && <Icon className="size-7 text-forest" strokeWidth={1.75} aria-hidden />}
              {way.marks.map((mark) => (
                <BrandMark key={mark} name={mark} />
              ))}
            </span>
          </div>
          <h1 className="font-display mt-6 max-w-2xl text-[clamp(2rem,4.6vw,3.1rem)] font-medium leading-[1.1] tracking-[-0.02em]">
            {way.title}
          </h1>
          <p className="font-body mt-4 max-w-xl text-[15px] leading-relaxed text-white/75 sm:text-base">
            {way.intro}
          </p>

          <dl className="mt-8 flex flex-wrap gap-3">
            {[
              ["Your setup", way.setup],
              ["On our side", way.onOurSide],
            ].map(([term, value]) => (
              <div key={term} className="rounded-2xl bg-white/[0.07] px-4 py-3">
                <dt className="font-body text-[11px] uppercase tracking-[0.12em] text-white/50">{term}</dt>
                <dd className="font-display mt-1 text-sm font-medium text-leaf">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <h2 className="font-display text-[clamp(1.6rem,3.2vw,2.2rem)] font-medium text-ink">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {way.steps.map(([title, body], index) => (
            <li key={title} className="rounded-2xl bg-mint p-6">
              <span className="font-display flex size-9 items-center justify-center rounded-full bg-forest text-sm text-white">
                {index + 1}
              </span>
              <h3 className="font-display mt-5 text-lg font-medium text-ink">{title}</h3>
              <p className="font-body mt-2 text-sm leading-relaxed text-ink/70">{body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="flex gap-3 rounded-2xl border border-slate-900/8 p-5">
            <Check className="mt-0.5 size-5 shrink-0 text-forest" />
            <p className="font-body text-sm leading-relaxed text-ink">
              <span className="font-medium">Good for: </span>
              {way.goodFor}
            </p>
          </div>
          <div className="flex gap-3 rounded-2xl border border-slate-900/8 p-5">
            <Wrench className="mt-0.5 size-5 shrink-0 text-forest" />
            <p className="font-body text-sm leading-relaxed text-ink">
              <span className="font-medium">Can&apos;t set it up? </span>
              The BigM team does it for you.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:flex">
          <Link
            href={BOOKING_PATH}
            className="font-display inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-leaf px-3 text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f] sm:px-6"
          >
            <Bike className="size-4" strokeWidth={2.25} />
            Book a delivery
          </Link>
          <a
            href={setupHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-display inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-ink px-3 text-sm font-semibold text-white transition-colors hover:bg-forest sm:px-6"
          >
            <MessageCircle className="size-4" strokeWidth={2.25} />
            Set this up
          </a>
        </div>

        <section className="mt-16 border-t border-slate-900/8 pt-10">
          <h2 className="font-display text-lg font-medium text-ink">Other ways to send us orders</h2>
          <ul className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {others.map((other) => {
              const OtherIcon = other.icon;
              return (
                <li key={other.slug}>
                  <Link
                    href={wayInHref(other.slug)}
                    className="group flex h-14 items-center gap-2.5 rounded-2xl border border-slate-900/8 px-3.5 sm:px-4 transition-colors hover:border-forest/30"
                  >
                    {OtherIcon && <OtherIcon className="size-6 shrink-0 text-forest" strokeWidth={1.75} aria-hidden />}
                    {other.marks.map((mark) => (
                      <BrandMark
                        key={mark}
                        name={mark}
                        className={mark === "WooCommerce" ? "h-8 w-[5rem]" : "size-6"}
                      />
                    ))}
                    {other.label && (
                      <span className="font-display truncate text-[15px] font-medium text-ink">{other.label}</span>
                    )}
                    <ArrowUpRight className="ml-auto hidden size-4 shrink-0 text-slate-300 group-hover:text-forest sm:block" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      <LandingFooter
        bookingHref={BOOKING_PATH}
        talkHref={whatsappLink("Hello Parcela, I have a question about a delivery.")}
        whatsappDisplay={WHATSAPP_DISPLAY}
      />
    </div>
  );
}
