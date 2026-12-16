import type { Metadata } from "next";
import { Suspense } from "react";
import { AssuranceBadges } from "@/components/home/AssuranceBadges";
import { BookingForm } from "@/components/book/BookingForm";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { BOOKING_PATH, WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";

export const metadata: Metadata = {
  title: "Book a delivery · Parcela",
  description: "Book a Parcela delivery for your business. Fill in the order and send it to us on WhatsApp.",
};

const talkHref = whatsappLink("Hello Parcela, I have a question about a delivery.");

export default function BookPage() {
  return (
    <div className="landing-site min-h-dvh bg-[#f3f8f2] text-foreground">
      <LandingNavbar bookingHref={BOOKING_PATH} sectionBase="/" />

      <header className="bg-ink pb-28 pt-32 text-white sm:pt-36">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-leaf">
            Book a delivery
          </p>
          <h1 className="font-display mt-4 max-w-2xl text-[clamp(2rem,4.4vw,3rem)] font-medium leading-[1.1] tracking-[-0.02em]">
            Tell us about the order. We&apos;ll handle the rest.
          </h1>
          <p className="font-body mt-4 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
            Deliveries in Sekondi-Takoradi, Accra, Kumasi and more cities. Fill in the pickup and delivery details; when
            you send, the order goes straight to our team and WhatsApp opens to confirm it.
          </p>
          <AssuranceBadges className="mt-6" />
        </div>
      </header>

      <main className="mx-auto -mt-16 max-w-6xl px-4 pb-20 sm:px-8">
        <Suspense>
          <BookingForm />
        </Suspense>
      </main>

      <LandingFooter bookingHref={BOOKING_PATH} talkHref={talkHref} whatsappDisplay={WHATSAPP_DISPLAY} />
    </div>
  );
}
