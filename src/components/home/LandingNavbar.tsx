"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bike, Clock3, Menu, MessageCircle, Search, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { linkTargetProps, WHATSAPP_DISPLAY, whatsappLink, RIDER_SIGNUP_PATH } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

const SECTION_LINKS = [
  { label: "How it works", id: "how" },
  { label: "For businesses", id: "businesses" },
  { label: "Tracking", id: "tracking" },
  { label: "Pricing", id: "pricing" },
  { label: "FAQs", id: "faq" },
] as const;

/**
 * Fixed (not sticky: html/body use overflow-x hidden, which breaks sticky).
 * Transparent over the hero photo, solid navy once the page scrolls.
 * The link for the section in view is highlighted.
 */
export function LandingNavbar({
  bookingHref,
  sectionBase = "",
}: {
  bookingHref: string;
  /** "" on the homepage; "/" on other pages so section links go back home. */
  sectionBase?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const sections = SECTION_LINKS.map((link) => document.getElementById(link.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
    );
    sections.forEach((section) => observer.observe(section));
    const onTop = () => {
      if (window.scrollY < 200) setActive(null);
    };
    window.addEventListener("scroll", onTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onTop);
    };
  }, []);

  // Mobile menu: lock page scroll, close on Escape or when widening to desktop.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onWide = () => desktop.matches && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onWide);
    };
  }, [menuOpen]);

  const solid = scrolled || menuOpen;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300",
        menuOpen
          ? "border-b border-white/10 bg-ink"
          : solid
          ? "border-b border-white/10 bg-ink/95 shadow-[0_8px_30px_rgb(2_6_23/0.25)] backdrop-blur-xl"
          : "border-b border-white/10 bg-transparent",
      )}
    >
      {/* Logo left; links grouped on the right with the actions (not centred) */}
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5 sm:h-20 sm:px-8 lg:px-10">
        <Link href="/" aria-label="Parcela home" className="mr-auto shrink-0">
          <Logo size="md" className="[&_span]:text-white" />
        </Link>

        <nav aria-label="Main" className="mr-4 hidden items-center gap-6 lg:flex xl:mr-8 xl:gap-10">
          {SECTION_LINKS.map((link) => {
            const isActive = active === link.id;
            return (
              <a
                key={link.id}
                href={`${sectionBase}#${link.id}`}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "font-display relative whitespace-nowrap py-2 text-[15px] font-normal tracking-[0.01em] transition-colors",
                  isActive ? "text-white" : "text-white/70 hover:text-white",
                )}
              >
                {link.label}
                <span
                  className={cn(
                    "absolute inset-x-0 -bottom-0.5 mx-auto h-0.5 rounded-full bg-primary-light transition-all duration-300",
                    isActive ? "w-full opacity-100" : "w-0 opacity-0",
                  )}
                  aria-hidden
                />
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href={RIDER_SIGNUP_PATH}
            className="font-display hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white xl:inline-flex"
          >
            <Bike className="size-4" strokeWidth={2.25} />
            Become a rider
          </Link>
          <Link
            href="/d"
            className="font-display hidden h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            <Search className="size-4" strokeWidth={2.25} />
            Track
          </Link>
          <span className="hidden h-5 w-px bg-white/15 sm:block" aria-hidden />
          <a
            href={bookingHref}
            {...linkTargetProps(bookingHref)}
            className={cn(
              "font-display h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-leaf px-4",
              menuOpen ? "hidden lg:inline-flex" : "inline-flex",
              "text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f] active:scale-[0.98] sm:h-11 sm:px-6",
            )}
          >
            Book a delivery
            <ArrowRight className="hidden size-4 sm:block" />
          </a>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="flex size-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 lg:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="landing-mobile-menu"
          aria-label="Mobile"
          className="fixed inset-x-0 bottom-0 top-16 flex flex-col overflow-y-auto bg-ink px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:top-20 sm:px-8 lg:hidden"
        >
          <ul className="flex-1">
            {[
              ...SECTION_LINKS.map((l) => ({ label: l.label, href: `${sectionBase}#${l.id}` })),
              { label: "Track a delivery", href: "/d" },
              { label: "Become a rider", href: RIDER_SIGNUP_PATH },
            ].map((item, index) => {
              const className =
                "group flex items-baseline gap-4 border-b border-white/10 py-4 text-white transition-colors hover:text-leaf";
              const content = (
                <>
                  <span className="font-body w-6 text-xs tabular-nums text-leaf/80">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="font-display flex-1 text-[1.65rem] font-medium leading-none tracking-[-0.01em]">
                    {item.label}
                  </span>
                  <ArrowUpRight className="size-5 self-center text-white/30 transition-colors group-hover:text-leaf" />
                </>
              );
              return (
                <li
                  key={item.href}
                  className="menu-item-in"
                  style={{ animationDelay: `${60 + index * 45}ms` }}
                >
                  {item.href.startsWith("/") && !item.href.includes("#") ? (
                    <Link href={item.href} className={className} onClick={() => setMenuOpen(false)}>
                      {content}
                    </Link>
                  ) : (
                    <a href={item.href} className={className} onClick={() => setMenuOpen(false)}>
                      {content}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="menu-item-in mt-8 space-y-4" style={{ animationDelay: "360ms" }}>
            <div className="grid grid-cols-2 gap-3">
              <a
                href={bookingHref}
                {...linkTargetProps(bookingHref)}
                onClick={() => setMenuOpen(false)}
                className="font-display inline-flex h-12 items-center justify-center gap-2 rounded-full bg-leaf text-sm font-semibold text-ink"
              >
                <Bike className="size-4" strokeWidth={2.25} />
                Book
              </a>
              <Link
                href="/d"
                onClick={() => setMenuOpen(false)}
                className="font-display inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-ink"
              >
                <Search className="size-4" strokeWidth={2.25} />
                Track
              </Link>
            </div>
            <a
              href={whatsappLink("Hello Parcela, I have a question about a delivery.")}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-leaf text-ink">
                <MessageCircle className="size-4" strokeWidth={2.25} />
              </span>
              <span className="flex-1">
                <span className="font-body block text-xs text-white/50">Talk to us on WhatsApp</span>
                <span className="font-display block text-sm font-medium text-white">{WHATSAPP_DISPLAY}</span>
              </span>
              <span className="font-body flex items-center gap-1 text-[11px] text-leaf">
                <Clock3 className="size-3.5" /> 24/7
              </span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
