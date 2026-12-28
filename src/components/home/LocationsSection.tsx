"use client";

import { MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { areaName, mapsLink, useLocations } from "@/lib/locations";
import { whatsappLink } from "@/lib/landing-contact";

const button =
  "font-display inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-opacity hover:opacity-90";

/** Parcela's pickup points, as the team saved them in admin. */
export function LocationsSection() {
  const locations = useLocations();
  return (
    <section
      id="locations"
      className="scroll-mt-24 border-t border-slate-900/5 bg-[#f3f8f2]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
        <Reveal>
          <div className="text-center">
            <h2 className="font-display text-[clamp(1.9rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.02em] text-ink">
              Our locations
            </h2>
            <p className="font-body mx-auto mt-3 max-w-xl text-sm text-muted sm:text-base">
              Businesses bring their packed parcels here, and our riders take
              them to the customer.
            </p>
          </div>
        </Reveal>
        <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-2">
          {locations.map((l) => (
            <Reveal key={l.city} className="h-full">
              <article className="flex h-full flex-col rounded-[1.5rem] bg-white p-6 shadow-[0_10px_30px_rgb(19_63_62/0.08)]">
                <span className="flex size-11 items-center justify-center rounded-full bg-leaf text-ink">
                  <MapPin className="size-5" strokeWidth={2.25} />
                </span>
                <p className="font-body mt-4 text-sm text-muted">{l.city}</p>
                <h3 className="font-display text-2xl font-medium text-ink">
                  {areaName(l)}
                </h3>
                <p className="font-body mt-2 text-sm leading-relaxed text-slate-700">
                  {l.address ||
                    "Message us before you come and we'll send you the exact directions."}
                </p>
                {l.phone && (
                  <a
                    href={`tel:${l.phone.replace(/[^0-9+]/g, "")}`}
                    className="font-body mt-2 inline-flex items-center gap-2 py-1 text-sm font-semibold text-forest"
                  >
                    <Phone className="size-4" strokeWidth={2.25} /> {l.phone}
                  </a>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <a
                    href={mapsLink(l)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${button} bg-ink text-white`}
                  >
                    <Navigation className="size-4" strokeWidth={2.25} /> Open in
                    Maps
                  </a>
                  <a
                    href={whatsappLink(
                      `Hello Parcela, please send me directions to your ${areaName(l)} location in ${l.city}.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${button} bg-leaf/25 text-ink`}
                  >
                    <MessageCircle className="size-4" strokeWidth={2.25} />{" "}
                    WhatsApp
                  </a>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
