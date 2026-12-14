"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Headset,
  MessageCircle,
  Navigation,
  Route,
  ShoppingCart,
  Sparkles,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";

type Feature = { icon: LucideIcon; title: string; body: string };

const FEATURES: Feature[] = [
  {
    icon: Store,
    title: "Built for businesses",
    body: "Made for online stores, shops, restaurants and sellers on Instagram and WhatsApp.",
  },
  {
    icon: Route,
    title: "Live in Sekondi-Takoradi",
    body: "Our riders cover Takoradi, Sekondi and the areas around them. More cities are coming soon.",
  },
  {
    icon: Navigation,
    title: "Tracking on every order",
    body: "Each delivery gets a tracking code, so your customer can follow it to the door.",
  },
  {
    icon: ShoppingCart,
    title: "Right at your checkout",
    body: "Customers choose Parcela when they pay, and the order comes straight to us.",
  },
  {
    icon: MessageCircle,
    title: "No website needed",
    body: "Send the order on WhatsApp and we take it from pickup to your customer.",
  },
  {
    icon: Headset,
    title: "People you can reach",
    body: "Questions about an order? Message us and a real person on our team answers.",
  },
];

/** Switch that flips on when the heading scrolls into view. */
function Toggle() {
  const ref = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOn(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          window.setTimeout(() => setOn(true), 450);
          observer.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        "relative inline-block h-[0.82em] w-[1.6em] translate-y-[0.06em] rounded-full align-baseline transition-colors duration-500",
        on ? "bg-forest" : "bg-slate-300",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 size-[0.62em] -translate-y-1/2 rounded-full bg-white shadow-sm transition-[left] duration-500 ease-out",
          on ? "left-[calc(100%-0.72em)]" : "left-[0.1em]",
        )}
      />
    </span>
  );
}

/**
 * About Parcela: a white panel floating over the van photo, with a headline,
 * one call to action and six short reasons to deliver with us.
 */
export function AboutSection({ talkHref }: { talkHref: string }) {
  return (
    <section id="about" className="relative isolate scroll-mt-24 overflow-hidden bg-[#fbfbf3]">
      {/* Phone/tablet: photo as a band on top. Desktop: photo fills the section behind the panel. */}
      <div className="relative aspect-[16/10] w-full sm:aspect-[2.4/1] lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto">
        <Image
          src="/landing/about-handover-hd.jpg"
          alt="A Parcela courier in green gloves handing a parcel to a customer"
          fill
          sizes="100vw"
          quality={92}
          className="object-cover object-[30%_center] lg:object-[left_center]"
        />
        {/* Soft fade into the panel side on desktop */}
        <div
          className="absolute inset-0 hidden bg-gradient-to-r from-transparent via-transparent to-[#fbfbf3]/70 lg:block"
          aria-hidden
        />
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-8 sm:pb-14 lg:flex lg:justify-end lg:px-10 lg:py-16">
        <Reveal>
          <div className="rounded-[1.5rem] bg-white px-5 py-8 -mt-10 relative shadow-[0_30px_80px_rgb(19_63_62/0.18)] sm:-mt-16 sm:px-8 lg:mt-0 sm:py-9 lg:w-[600px] lg:max-w-none lg:px-10 lg:py-10">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-forest">
                  About Parcela
                </p>
                <h2 className="font-display mt-3 text-[clamp(1.8rem,3.4vw,2.5rem)] font-medium leading-[1.08] tracking-[-0.02em] text-ink">
                  Your shop sells.
                  <br />
                  <span className="text-forest">We</span> <Toggle /> deliver.
                </h2>
              </div>
              <a
                href={talkHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-display inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-forest active:scale-[0.98] sm:self-auto"
              >
                <Sparkles className="size-4 text-leaf" strokeWidth={2.25} />
                Let&apos;s talk delivery
              </a>
            </div>
            <p className="font-body mt-4 max-w-lg text-sm leading-relaxed text-muted">
              Parcela is a delivery service for businesses in Ghana. We pick up orders from your
              shop and deliver them to your customers, with tracking from the moment an order
              leaves.
            </p>

            <div className="mt-6 grid gap-1 sm:grid-cols-2 sm:gap-x-3">
              {FEATURES.map((feature, index) => {
                const Icon = feature.icon;
                const raised = index === 0;
                return (
                  <div
                    key={feature.title}
                    className={cn(
                      "group flex gap-3.5 rounded-xl p-3.5 transition-[background-color,box-shadow,transform] duration-300",
                      raised
                        ? "bg-white shadow-[0_10px_30px_rgb(19_63_62/0.12)]"
                        : "hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_10px_30px_rgb(19_63_62/0.12)]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "mt-0.5 size-5 shrink-0 transition-colors",
                        raised ? "text-forest" : "text-ink group-hover:text-forest",
                      )}
                      strokeWidth={2}
                    />
                    <div>
                      <h3 className="font-display text-[15px] font-medium text-ink">{feature.title}</h3>
                      <p className="font-body mt-1 text-[13px] leading-relaxed text-muted">
                        {feature.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
