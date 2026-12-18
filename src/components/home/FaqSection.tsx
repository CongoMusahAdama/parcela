"use client";

import { useState, type FormEvent } from "react";
import { ChevronRight, CircleHelp, Send } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "Where do you deliver?",
    a: "We deliver across Sekondi-Takoradi, and in Accra, Tema, Kumasi, Cape Coast, Tamale and more cities. The full list is in the pricing section. Message us if you are not sure we cover your area.",
  },
  {
    q: "How do my customers track their order?",
    a: "Every delivery gets a tracking link and code. Your customer enters the code on the Track page and sees each step until it reaches their door.",
  },
  {
    q: "How do I add Parcela to my checkout?",
    a: "Talk to us and we'll set it up with your store. It works with stores we build, Shopify and WooCommerce, and a simple “Deliver with Parcela” link for Instagram and WhatsApp sellers.",
  },
  {
    q: "I don't have a website. Can I still use Parcela?",
    a: "Yes. Book a delivery by sending us the order on WhatsApp, and our team arranges the pickup.",
  },
  {
    q: "How much does delivery cost?",
    a: "Within Sekondi-Takoradi, from GH₵ 20 and never more than GH₵ 80, depending on the parcel size and distance. A standard parcel from Accra to another city is usually GH₵ 35 to GH₵ 110, depending on the city. Use the estimator on this page, and we confirm the exact price before pickup.",
  },
  {
    q: "Do I need an account?",
    a: "No. Businesses and customers never need to sign up or log in.",
  },
] as const;

/** Big question mark with chat bubbles and a parcel, in the site greens. */
function AskIllustration() {
  return (
    <svg viewBox="0 0 320 230" className="mx-auto h-auto w-full max-w-[300px]" aria-hidden>
      <ellipse cx="160" cy="120" rx="118" ry="96" fill="#dcf3d9" />
      <ellipse cx="160" cy="214" rx="96" ry="8" fill="#133f3e" opacity="0.1" />
      {/* Question mark: dark offset for depth, bright face on top */}
      <g transform="translate(7 7)" stroke="#1f7a6c" strokeWidth="28" strokeLinecap="round" fill="none">
        <path d="M118 78 a42 42 0 1 1 62 37 c-14 8 -20 17 -20 32 v6" />
      </g>
      <circle cx="167" cy="196" r="15" fill="#1f7a6c" />
      <g stroke="#88e07b" strokeWidth="28" strokeLinecap="round" fill="none">
        <path d="M118 78 a42 42 0 1 1 62 37 c-14 8 -20 17 -20 32 v6" />
      </g>
      <circle cx="160" cy="189" r="15" fill="#88e07b" />
      {/* Parcel */}
      <g transform="translate(52 150)">
        <path d="M0 18 L30 6 L60 18 L30 30 Z" fill="#c4ecbd" />
        <path d="M0 18 L30 30 V62 L0 50 Z" fill="#1f7a6c" />
        <path d="M60 18 L30 30 V62 L60 50 Z" fill="#133f3e" />
        <path d="M15 12 L45 24 V34" stroke="#88e07b" strokeWidth="4" fill="none" />
      </g>
      {/* Chat bubbles */}
      <g transform="translate(236 40)">
        <rect width="54" height="38" rx="12" fill="#133f3e" />
        <path d="M12 36 L8 48 L22 37 Z" fill="#133f3e" />
        <text x="27" y="26" textAnchor="middle" fontSize="20" fontWeight="600" fill="#88e07b" fontFamily="sans-serif">
          ?
        </text>
      </g>
      <g transform="translate(232 98)">
        <rect width="44" height="28" rx="10" fill="#ffffff" stroke="#c4ecbd" strokeWidth="2" />
        <circle cx="13" cy="14" r="3" fill="#1f7a6c" />
        <circle cx="22" cy="14" r="3" fill="#1f7a6c" />
        <circle cx="31" cy="14" r="3" fill="#1f7a6c" />
      </g>
    </svg>
  );
}

/**
 * FAQ: questions as separate cards on the left; on the right an illustration
 * and a box to ask anything, which opens WhatsApp with the question filled in.
 */
export function FaqSection({ whatsappNumber }: { whatsappNumber: string }) {
  const [open, setOpen] = useState<number | null>(0);
  const [question, setQuestion] = useState("");

  function ask(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Parcela, ${text}`)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setQuestion("");
  }

  return (
    <section id="faq" className="scroll-mt-24 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        <Reveal>
          <div className="text-center">
            <h2 className="font-display text-[clamp(1.9rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.02em] text-ink">
              Frequently asked questions
            </h2>
            <p className="font-body mt-3 text-sm text-muted sm:text-base">
              Quick answers for businesses and their customers.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:gap-16">
          <Reveal delay={1}>
            <ul className="space-y-3">
              {FAQS.map((item, index) => {
                const isOpen = open === index;
                const panelId = `faq-panel-${index}`;
                return (
                  <li
                    key={item.q}
                    className={cn(
                      "rounded-xl border transition-[border-color,background-color,box-shadow] duration-200",
                      isOpen
                        ? "border-forest/30 bg-[#f3f8f2] shadow-[0_8px_24px_rgb(19_63_62/0.07)]"
                        : "border-slate-900/8 bg-gradient-to-r from-white to-[#f6f9f6] hover:border-forest/25",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : index)}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span
                        className={cn(
                          "font-display text-[15px] sm:text-base",
                          isOpen ? "font-medium text-ink" : "text-slate-700",
                        )}
                      >
                        {item.q}
                      </span>
                      <ChevronRight
                        className={cn(
                          "size-5 shrink-0 transition-transform duration-200",
                          isOpen ? "rotate-90 text-forest" : "text-slate-500",
                        )}
                      />
                    </button>
                    <div
                      id={panelId}
                      className={cn(
                        "grid transition-[grid-template-rows] duration-200 ease-out",
                        isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                      )}
                    >
                      <div className="overflow-hidden">
                        <p className="font-body px-5 pb-5 text-sm leading-relaxed text-muted">
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Reveal>

          <Reveal delay={2}>
            <div className="mx-auto max-w-sm text-center">
              <AskIllustration />
              <h3 className="font-display mt-6 text-xl font-medium text-ink">Ask any question</h3>
              <p className="font-body mt-2 text-sm leading-relaxed text-muted">
                Didn&apos;t find your answer? Ask us anything and our team replies on WhatsApp.
              </p>
              <form onSubmit={ask} className="mt-6">
                <label htmlFor="faq-ask" className="sr-only">
                  Your question
                </label>
                <div className="relative">
                  <input
                    id="faq-ask"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Write your question here…"
                    className="font-body h-12 w-full rounded-xl border border-slate-900/12 bg-white pl-4 pr-11 text-sm text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-forest focus:ring-2 focus:ring-forest/15"
                  />
                  <CircleHelp className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                </div>
                <button
                  type="submit"
                  disabled={!question.trim()}
                  className="font-display mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-forest px-7 text-sm font-semibold text-white transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send className="size-4" strokeWidth={2.25} />
                  Send question
                </button>
              </form>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
