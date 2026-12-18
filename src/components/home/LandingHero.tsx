"use client";

import type React from "react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bike, ChevronRight, Search } from "lucide-react";
import { AssuranceBadges } from "@/components/home/AssuranceBadges";
import { linkTargetProps, RIDER_SIGNUP_PATH } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

/** Background photos, cross-faded behind the same headline. */
const SLIDES = [
  {
    src: "/landing/hero-delivery-hd.jpg",
    label: "Doorstep delivery",
    position: "object-[78%_center] md:object-[88%_15%]",
  },
  {
    src: "/landing/hero-bus-hd.jpg",
    label: "Delivery between cities",
    position: "object-[75%_center] sm:object-[68%_center]",
  },
] as const;

const SLIDE_MS = 5000;

/** Headline words, revealed one after another on load and on every slide change. */
const HEADLINE_WORDS = ["Your", "orders,", "delivered", "and", "tracked", "to", "your", "customer's"];
const WORD_STAGGER_MS = 55;

/**
 * Split hero over a full-bleed photo carousel.
 * On load the first photo fades in and settles, then the headline, text and
 * buttons rise in. After that the photos cross-fade every few seconds with a
 * slow zoom; the text stays put. Dots at the bottom jump to a photo.
 */
export function LandingHero({ bookingHref }: { bookingHref: string }) {
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const firstImageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // Cached image: onLoad may have fired before hydration.
    if (firstImageRef.current?.complete) setLoaded(true);
    // Never leave the hero hidden if the image is slow or fails.
    const fallback = window.setTimeout(() => setLoaded(true), 2500);
    return () => window.clearTimeout(fallback);
  }, []);

  // Auto-advance; restarting the timer whenever the slide changes means a
  // dot click gets a full interval before the next change.
  useEffect(() => {
    if (!loaded || reduceMotion) return;
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [active, loaded, reduceMotion]);

  const goTo = useCallback((index: number) => setActive(index), []);

  // Tracks whether the headline is on its first reveal (slower start).
  const [firstRun, setFirstRun] = useState(true);
  useEffect(() => {
    if (active !== 0) setFirstRun(false);
  }, [active]);

  const rise = (delayMs: number) => ({
    className: cn(
      "transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none",
      loaded ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0",
    ),
    style: { transitionDelay: loaded ? `${delayMs}ms` : "0ms" },
  });

  // First reveal waits for the photo to fade in; later slides replay at once.
  const wordBaseDelay = firstRun ? 350 : 80;
  const buttons = rise(650);
  const badges = rise(800);
  const dots = rise(900);

  return (
    <section
      className="relative isolate overflow-hidden bg-ink"
      aria-roledescription="carousel"
      aria-label="Parcela deliveries"
    >
      {SLIDES.map((slide, index) => {
        const isActive = index === active;
        return (
          <Image
            key={slide.src}
            ref={index === 0 ? firstImageRef : undefined}
            src={slide.src}
            alt=""
            aria-hidden
            fill
            priority={index === 0}
            sizes="100vw"
            quality={90}
            onLoad={index === 0 ? () => setLoaded(true) : undefined}
            className={cn(
              "-z-20 object-cover ease-out motion-reduce:transition-none",
              slide.position,
              // Opacity cross-fades quickly; scale drifts slowly for a gentle zoom.
              "transition-[opacity,transform] [transition-duration:1400ms,7000ms]",
              loaded && isActive ? "opacity-100" : "opacity-0",
              loaded && isActive ? "scale-100" : "scale-[1.08]",
            )}
          />
        );
      })}

      {/* Readability: dark on the text side, clear over the photo's subject */}
      <div
        className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0b2928]/85 via-[#0b2928]/40 to-[#0b2928]/10 md:bg-gradient-to-r md:from-[#0b2928]/70 md:via-[#0b2928]/25 md:to-transparent"
        aria-hidden
      />

      {/* Light shade behind the text block only, so the photo stays clear */}
      <div
        className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-black/45 to-transparent"
        aria-hidden
      />

      {/* Text sits low-left (not vertically centred) with generous spacing */}
      <div className="mx-auto flex min-h-svh max-w-7xl items-end px-5 pb-20 pt-28 sm:px-8 sm:pb-24 md:min-h-[min(90vh,760px)] md:pt-36 md:pb-28 lg:px-10">
        <div className="max-w-xl">
          <h1
            aria-label="Your orders, delivered and tracked to your customer's door."
            className="font-display max-w-[16ch] text-[clamp(2.1rem,4.1vw,3.3rem)] font-medium leading-[1.1] tracking-[-0.02em] text-white [text-shadow:0_2px_24px_rgb(0_0_0/0.35)]"
          >
            {/* Remounts per slide (key) so the word-by-word reveal replays */}
            <span key={active} aria-hidden className={cn(loaded && "hero-words-run")}>
              {HEADLINE_WORDS.map((word, index) => (
                <Fragment key={index}>
                  <span className="hero-word">
                    <span style={{ animationDelay: `${wordBaseDelay + index * WORD_STAGGER_MS}ms` }}>
                      {word}
                    </span>
                  </span>{" "}
                </Fragment>
              ))}
              <span className="hero-word">
                <span
                  className="hero-door text-primary-light"
                  style={
                    {
                      animationDelay: `${wordBaseDelay + HEADLINE_WORDS.length * WORD_STAGGER_MS}ms`,
                      "--underline-delay": `${wordBaseDelay + HEADLINE_WORDS.length * WORD_STAGGER_MS + 450}ms`,
                    } as React.CSSProperties
                  }
                >
                  door.
                </span>
              </span>
            </span>
          </h1>
          <div
            className={cn("mt-9 grid grid-cols-2 gap-3 sm:flex sm:gap-4", buttons.className)}
            style={buttons.style}
          >
            <a
              href={bookingHref}
              {...linkTargetProps(bookingHref)}
              className="font-display inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-leaf px-3 sm:px-6 text-sm font-semibold text-ink shadow-[0_8px_24px_rgb(136_224_123/0.3)] transition-colors hover:bg-[#9be88f] active:scale-[0.98]"
            >
              <Bike className="size-4" strokeWidth={2.25} />
              Book a delivery
            </a>
            <Link
              href="/d"
              className="font-display inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-3 sm:px-6 text-sm font-semibold text-ink transition-colors hover:bg-white/85 active:scale-[0.98]"
            >
              <Search className="size-4" strokeWidth={2.25} />
              Track a delivery
            </Link>
          </div>
          <Link
            href={RIDER_SIGNUP_PATH}
            className={cn(
              "font-display group mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-forest py-1.5 pl-1.5 pr-5 text-sm font-semibold text-white shadow-[0_8px_24px_rgb(31_122_108/0.35)] transition-colors hover:bg-[#238a7a] active:scale-[0.98] sm:mt-4 sm:w-auto sm:justify-start",
              buttons.className,
            )}
            style={buttons.style}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-leaf text-ink">
              <Bike className="size-4" strokeWidth={2.25} />
            </span>
            Have a motorbike? Become a rider
            <ChevronRight className="size-4 text-white/80 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <AssuranceBadges className={cn("mt-6", badges.className)} style={badges.style} />
        </div>
      </div>

      {/* Slide controls: label of the current photo + progress dots */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-6 sm:bottom-8",
          dots.className,
        )}
        style={dots.style}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
          <p className="font-body hidden text-xs tracking-wide text-white/60 sm:block" aria-live="polite">
            {String(active + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
            <span className="mx-2 text-white/30">·</span>
            {SLIDES[active].label}
          </p>
          <div className="flex items-center gap-2 sm:ml-auto">
            {SLIDES.map((slide, index) => {
              const isActive = index === active;
              return (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => goTo(index)}
                  aria-label={`Show photo ${index + 1}: ${slide.label}`}
                  aria-current={isActive}
                  className={cn(
                    "relative h-1.5 overflow-hidden rounded-full bg-white/30 transition-[width] duration-500",
                    isActive ? "w-10" : "w-4 hover:bg-white/50",
                  )}
                >
                  {isActive && (
                    <span
                      key={active}
                      className="absolute inset-0 origin-left rounded-full bg-leaf"
                      style={{
                        animation:
                          loaded && !reduceMotion
                            ? `hero-slide-progress ${SLIDE_MS}ms linear forwards`
                            : "none",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
