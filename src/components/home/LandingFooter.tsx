import Link from "next/link";
import { ArrowRight, Bike, MessageCircle, Search } from "lucide-react";
import { linkTargetProps, RIDER_SIGNUP_PATH } from "@/lib/landing-contact";
import { Logo } from "@/components/brand/Logo";

const EXPLORE = [
  { label: "How it works", href: "/#how" },
  { label: "For businesses", href: "/#businesses" },
  { label: "Tracking", href: "/#tracking" },
  { label: "Pricing", href: "/#pricing" },
  { label: "About", href: "/#about" },
  { label: "Locations", href: "/#locations" },
  { label: "FAQs", href: "/#faq" },
] as const;

const linkClass =
  "font-body -my-1.5 inline-block py-1.5 text-sm text-white/65 transition-colors hover:text-leaf";

export function LandingFooter({
  bookingHref,
  talkHref,
  whatsappDisplay,
}: {
  bookingHref: string;
  talkHref: string;
  whatsappDisplay: string;
}) {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-ink text-white">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        {/* Call to action */}
        <div className="flex flex-col gap-5 border-b border-white/10 py-8 sm:gap-6 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-[clamp(1.6rem,3.2vw,2.25rem)] font-medium leading-[1.12] tracking-tight">
              Ready to deliver with <span className="text-leaf">Parcela?</span>
            </h2>
            <p className="font-body mt-3 hidden max-w-md text-sm leading-relaxed text-white/65 sm:block">
              Send us your first order today. We pick it up, deliver it, and your customer tracks
              it to the door.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <a
              href={bookingHref}
              {...linkTargetProps(bookingHref)}
              className="font-display inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-leaf px-3 sm:px-6 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
            >
              <Bike className="size-4" strokeWidth={2.25} />
              Book a delivery
            </a>
            <Link
              href="/d"
              className="font-display inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-3 sm:px-6 text-sm font-semibold text-ink transition-colors hover:bg-white/85"
            >
              <Search className="size-4" strokeWidth={2.25} />
              Track a delivery
            </Link>
          </div>
        </div>

        {/* Columns */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 py-8 sm:gap-8 sm:py-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1 sm:block sm:max-w-xs">
            <Logo size="md" className="[&_span]:text-white" />
            {/* Phones: WhatsApp sits beside the logo instead of its own column */}
            <a
              href={talkHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display inline-flex h-10 items-center gap-2 rounded-full bg-white/8 pl-1.5 pr-4 text-sm font-medium text-white sm:hidden"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-leaf text-ink">
                <MessageCircle className="size-3.5" strokeWidth={2.25} />
              </span>
              {whatsappDisplay}
            </a>
            <p className="font-body mt-4 hidden text-sm leading-relaxed text-white/65 sm:block">
              Delivery for businesses in Sekondi-Takoradi, Accra, Kumasi and more cities. We pick up from online stores, shops and
              restaurants and deliver to their customers, with tracking all the way.
            </p>
          </div>

          <nav aria-label="Footer">
            <h3 className="font-display text-xs font-medium uppercase tracking-[0.14em] text-white/45">
              Explore
            </h3>
            <ul className="mt-4 grid gap-y-2.5 sm:grid-cols-2 sm:gap-x-6">
              {EXPLORE.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className={linkClass}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h3 className="font-display text-xs font-medium uppercase tracking-[0.14em] text-white/45">
              Get started
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a href={bookingHref} {...linkTargetProps(bookingHref)} className={linkClass}>
                  Book a delivery
                </a>
              </li>
              <li>
                <Link href="/d" className={linkClass}>
                  Track a delivery
                </Link>
              </li>
              <li>
                <a href={talkHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  Add Parcela to your checkout
                </a>
              </li>
              <li>
                <Link href={RIDER_SIGNUP_PATH} className={linkClass}>
                  Become a rider
                </Link>
              </li>
            </ul>
          </div>

          <div className="hidden sm:block">
            <h3 className="font-display text-xs font-medium uppercase tracking-[0.14em] text-white/45">
              Contact
            </h3>
            <a
              href={talkHref}
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-4 inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 transition-colors hover:border-leaf/40 hover:bg-white/10"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-leaf text-ink">
                <MessageCircle className="size-4" strokeWidth={2.25} />
              </span>
              <span>
                <span className="font-body block text-xs text-white/50">WhatsApp</span>
                <span className="font-display block text-sm font-medium text-white">
                  {whatsappDisplay}
                </span>
              </span>
              <ArrowRight className="size-4 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:text-leaf" />
            </a>
          </div>
        </div>

        {/* Bottom strip */}
        <div className="flex flex-col gap-3 border-t border-white/10 py-5 text-[11px] text-white/45 sm:gap-4 sm:py-6 sm:text-xs md:flex-row md:items-start md:justify-between md:gap-10">
          <div className="max-w-2xl space-y-1.5">
            <p className="font-body text-white/60">© {year} Parcela. All rights reserved.</p>
            <p className="font-body leading-relaxed">
              The Parcela name, logo, website design and content are protected by copyright and
              trademark law. Copying, reproducing or distributing any part of this site without
              written permission is prohibited and may lead to legal action.
            </p>
          </div>
          <p className="font-body shrink-0 md:text-right">
            Powered by{" "}
            <span className="font-display font-semibold text-white/85">BigM Technologies</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
