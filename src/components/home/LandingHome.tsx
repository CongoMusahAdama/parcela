"use client";

import { useEffect, useRef } from "react";
import { MessageCircle } from "lucide-react";
import { PricingSection } from "@/components/home/PricingSection";
import { TrustSection } from "@/components/home/TrustSection";
import { FaqSection } from "@/components/home/FaqSection";
import { AboutSection } from "@/components/home/AboutSection";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import { LandingHero } from "@/components/home/LandingHero";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LocationsSection } from "@/components/home/LocationsSection";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { TrackingSection } from "@/components/home/TrackingSection";
import { WhoItsForSection } from "@/components/home/WhoItsForSection";
import { RiderSignupSection } from "@/components/home/RiderSignupSection";
import { Reveal } from "@/components/home/Reveal";
import { SectionHeading } from "@/components/home/SectionHeading";
import {
  BOOKING_PATH,
  WHATSAPP_DISPLAY,
  WHATSAPP_NUMBER,
  whatsappLink,
} from "@/lib/landing-contact";

const bookingHref = BOOKING_PATH;
const talkToUsWhatsApp = whatsappLink(
  "Hello Parcela, I'd like to add Parcela delivery to my store's checkout.",
);

/**
 * Section headings (h2) rise out of a mask as they scroll into view.
 * Added here once so every section gets it without each one opting in.
 */
function useHeadingReveal(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const headings = Array.from(
      el.querySelectorAll<HTMLElement>("main h2, footer h2"),
    );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    headings.forEach((h) => h.classList.add("heading-reveal"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -6% 0px" },
    );
    headings.forEach((h) => observer.observe(h));
    return () => observer.disconnect();
  }, [root]);
}

export function LandingHome() {
  const rootRef = useRef<HTMLDivElement>(null);
  useHeadingReveal(rootRef);
  return (
    <div ref={rootRef} className="min-h-dvh bg-white text-foreground">
      <LandingNavbar bookingHref={bookingHref} />
      <LandingHero bookingHref={bookingHref} />
      <main>
        <TrustSection />
        <HowItWorksSection />

        <WhoItsForSection
          bookingHref={bookingHref}
          talkHref={talkToUsWhatsApp}
        />

        <TrackingSection />

        <PricingSection />

        <RiderSignupSection />

        <section
          id="checkout"
          className="scroll-mt-24 border-t border-slate-900/5 bg-white"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
            <Reveal>
              <div className="flex flex-col gap-6 rounded-[1.75rem] bg-ink px-6 py-10 text-white sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl">
                  <SectionHeading
                    light
                    className="text-[clamp(1.9rem,4vw,2.75rem)]"
                  >
                    Selling online? Add Parcela to your checkout.
                  </SectionHeading>
                  <p className="font-body mt-3 text-sm leading-relaxed text-white/75 sm:text-base">
                    Your customers choose Parcela when they pay. The order comes
                    straight to us, we arrange the pickup, and your customer
                    gets a tracking link.
                  </p>
                </div>
                <a
                  href={talkToUsWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-display inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-leaf px-6 text-sm font-semibold text-ink transition-opacity hover:opacity-90"
                >
                  <MessageCircle className="size-4" strokeWidth={2.25} />
                  Talk to us
                </a>
              </div>
            </Reveal>
          </div>
        </section>

        <AboutSection talkHref={talkToUsWhatsApp} />

        <LocationsSection />

        <FaqSection whatsappNumber={WHATSAPP_NUMBER} />
      </main>

      <LandingFooter
        bookingHref={bookingHref}
        talkHref={talkToUsWhatsApp}
        whatsappDisplay={WHATSAPP_DISPLAY}
      />
    </div>
  );
}
