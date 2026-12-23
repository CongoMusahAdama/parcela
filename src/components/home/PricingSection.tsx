"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Bike, MapPin } from "lucide-react";
import Link from "next/link";
import { BOOKING_PATH } from "@/lib/landing-contact";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";
import { currentPricing, routePrice, usePricing, withinAccraOf, type DeliveryPricing } from "@/lib/delivery-pricing";

/* ------------------------------------------------------------------------ */
/* PLACEHOLDER DATA: check the areas and rates below against Parcela's real  */
/* coverage and prices before going live. Everything else reads from these. */
/* ------------------------------------------------------------------------ */

/** Our home city: priced area by area. */
export const SERVICE_CITY = "Sekondi-Takoradi";

/**
 * Other cities we deliver to. `fromAccra` is the suggested door-to-door price
 * range (GH₵) for a standard parcel sent from Accra. Routes without a price are
 * quoted on WhatsApp. Keep the names in step with DELIVERY_CITIES in the API.
 */
export const CITIES: readonly { name: string; fromAccra?: readonly [number, number] }[] = [
  { name: "Accra" },
  { name: "Tema" },
  { name: "Kasoa", fromAccra: [35, 50] },
  { name: "Winneba", fromAccra: [35, 50] },
  { name: "Cape Coast", fromAccra: [50, 60] },
  { name: "Tarkwa", fromAccra: [50, 65] },
  { name: "Kumasi", fromAccra: [50, 65] },
  { name: "Sunyani", fromAccra: [55, 70] },
  { name: "Koforidua", fromAccra: [45, 60] },
  { name: "Ho", fromAccra: [50, 65] },
  { name: "Tamale", fromAccra: [70, 90] },
  { name: "Bolgatanga", fromAccra: [85, 110] },
  { name: "Wa", fromAccra: [85, 110] },
];


/** Our city in a typed place: "Kumasi" or "Adum, Kumasi" -> "Kumasi". Null for areas of Sekondi-Takoradi. */
export function cityOf(place: string): string | null {
  const text = place.trim().toLowerCase();
  const city = CITIES.find(({ name }) => {
    const n = name.toLowerCase();
    return text === n || text.endsWith(` ${n}`) || text.endsWith(`,${n}`);
  });
  return city?.name ?? null;
}

export const isCity = (place: string) => cityOf(place) !== null;

/** "Kumasi", or "Anaji, Sekondi-Takoradi" for an area of our home city. */
export const placeLabel = (place: string) => (isCity(place) ? place : `${place}, ${SERVICE_CITY}`);

/** Options for a place picker: areas of Sekondi-Takoradi, then the other cities. */
export function PlaceOptions({ otherArea }: { otherArea?: string }) {
  return (
    <>
      <optgroup label={SERVICE_CITY}>
        {AREAS.map((a) => (
          <option key={a.name}>{a.name}</option>
        ))}
        {otherArea && <option>{otherArea}</option>}
      </optgroup>
      <optgroup label="Other cities">
        {CITIES.map((c) => (
          <option key={c.name}>{c.name}</option>
        ))}
      </optgroup>
    </>
  );
}

/** Areas we cover in Sekondi-Takoradi, with rough coordinates for the estimate. */
export const AREAS = [
  { name: "Market Circle", lat: 4.897, lng: -1.76 },
  { name: "Takoradi Harbour", lat: 4.889, lng: -1.744 },
  { name: "Beach Road", lat: 4.888, lng: -1.748 },
  { name: "Airport Ridge", lat: 4.895, lng: -1.775 },
  { name: "Tanokrom", lat: 4.906, lng: -1.765 },
  { name: "Kwesimintsim", lat: 4.911, lng: -1.778 },
  { name: "Anaji", lat: 4.918, lng: -1.79 },
  { name: "Effia", lat: 4.92, lng: -1.755 },
  { name: "Effiakuma", lat: 4.925, lng: -1.77 },
  { name: "Apremdo", lat: 4.933, lng: -1.805 },
  { name: "Fijai", lat: 4.935, lng: -1.73 },
  { name: "Mpintsin", lat: 4.94, lng: -1.745 },
  { name: "Ketan", lat: 4.942, lng: -1.723 },
  { name: "Sekondi", lat: 4.934, lng: -1.709 },
  { name: "Essikado", lat: 4.95, lng: -1.715 },
  { name: "Kojokrom", lat: 4.952, lng: -1.728 },
] as const;

export const SIZES = [
  { id: "small", label: "Small", hint: "Phone, clothes, documents" },
  { id: "medium", label: "Medium", hint: "Shoebox, food order" },
  { id: "large", label: "Large", hint: "Carton, small appliance" },
] as const;

export type SizeId = (typeof SIZES)[number]["id"];

/**
 * Sekondi-Takoradi price grid (GH₵) by road distance and parcel size: the
 * starting grid in the rider and payments spec. Keep the cap in step.
 */
export const DISTANCE_BANDS = [
  { upToKm: 5, label: "Up to 5 km" },
  { upToKm: 10, label: "5 to 10 km" },
  { upToKm: Infinity, label: "Over 10 km" },
] as const;

export const PRICE_GRID: Record<SizeId, readonly [number, number, number]> = {
  small: [20, 30, 45],
  medium: [25, 40, 60],
  large: [35, 55, 80],
};

/** No delivery within Sekondi-Takoradi costs more than this (GH₵): the default; admin can change it. */
export const MAX_PRICE = 80;

/** Straight-line distance × 1.3 is a fair stand-in for road distance. */
const ROAD_FACTOR = 1.3;

/* ------------------------------------------------------------------------ */

function roadKm(a: (typeof AREAS)[number], b: (typeof AREAS)[number]) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
}

/** Which row of the grid a distance falls in. */
export const bandFor = (km: number, p: DeliveryPricing = currentPricing()) => (km <= p.bandsKm[0] ? 0 : km <= p.bandsKm[1] ? 1 : 2);

/**
 * Price between two places, or null when we have no set price (we quote it on
 * WhatsApp). Inside Sekondi-Takoradi it is one price from the grid, with `band`
 * its row; between cities it is a range for a standard parcel from Accra.
 */
export function estimate(
  fromArea: string,
  toArea: string,
  size: SizeId,
  p: DeliveryPricing = currentPricing(),
): { km: number | null; band: number | null; low: number; high: number } | null {
  const fromCity = cityOf(fromArea);
  const toCity = cityOf(toArea);
  const from = AREAS.find((a) => a.name === fromArea);
  const to = AREAS.find((a) => a.name === toArea);
  const km = from && to ? roadKm(from, to) : null;
  // A price the team set for this exact route comes first.
  const fixed = routePrice(p, fromArea, toArea, size);
  if (fixed !== null) return { km, band: null, low: fixed, high: fixed };
  if (fromCity === "Accra" && toCity === "Accra") {
    const [low, high] = withinAccraOf(p);
    return { km: null, band: null, low, high };
  }
  if (fromCity || toCity) {
    // The intercity prices are for a standard parcel sent from Accra.
    if (fromCity !== "Accra" || size === "large") return null;
    const range = AREAS.some((a) => a.name === toArea) ? p.accraToHome : toCity ? p.fromAccra[toCity] : undefined;
    return range ? { km: null, band: null, low: range[0], high: range[1] } : null;
  }
  if (km === null) return null;
  const band = bandFor(km, p);
  const price = Math.min(p.maxPrice, p.grid[size][band]!);
  return { km, band, low: price, high: price };
}

/* ------------------------------------------------------------------------ */

const selectClass =
  "font-body h-12 w-full appearance-none rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white outline-none transition-colors focus:border-leaf focus:ring-2 focus:ring-leaf/20 [&_optgroup]:text-ink [&_option]:text-ink";

/**
 * Where we deliver + price estimate: between areas of Sekondi-Takoradi, and
 * from Accra to other cities. Other routes are quoted on WhatsApp.
 */
export function PricingSection() {
  const [from, setFrom] = useState<string>("Market Circle");
  const [to, setTo] = useState<string>("Anaji");
  const [size, setSize] = useState<SizeId>("small");

  const pricing = usePricing();
  const result = useMemo(() => estimate(from, to, size, pricing), [from, to, size, pricing]);

  const bookHref = `${BOOKING_PATH}?${new URLSearchParams({ from, to, size }).toString()}`;

  return (
    <section id="pricing" className="relative scroll-mt-24 overflow-hidden bg-ink">
      {/* The rider photo is the section background. It is portrait, so on desktop it covers the left
          side and fades into ink under the content rather than being stretched across the full width. */}
      <div className="absolute inset-0 lg:right-auto lg:w-[50%]" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/landing/pricing-rider.webp"
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover object-[35%_30%] lg:object-[40%_0%]"
        />
        <div className="absolute inset-0 bg-ink/80 lg:hidden" />
        <div className="absolute inset-0 hidden bg-gradient-to-r from-ink/10 via-ink/70 to-ink lg:block" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-16 lg:ml-[34%] lg:max-w-none lg:py-14 lg:pl-10 xl:pr-[max(2rem,calc((100vw-80rem)/2))]">
        <Reveal>
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-leaf">
            Coverage and pricing
          </p>
          <h2 className="font-display mt-3 text-[clamp(1.9rem,3.6vw,2.6rem)] font-medium leading-[1.12] tracking-[-0.02em] text-white">
            Where we deliver, and what it costs
          </h2>
          <p className="font-body mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
            We&apos;re live in {SERVICE_CITY}, Accra, Kumasi and more cities across Ghana. No delivery
            within {SERVICE_CITY} costs more than GH₵ {pricing.maxPrice}. Pick two places to see an
            estimate.
          </p>
        </Reveal>

        <div className="mt-7 grid gap-6 lg:grid-cols-2 lg:items-start">
          <Reveal>
            <div className="rounded-2xl bg-white p-4 shadow-[0_18px_40px_rgb(0_0_0/0.18)]">
              <p className="font-display flex items-center gap-2 text-base font-medium text-ink">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf opacity-75" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-forest" />
                </span>
                {SERVICE_CITY}
                <span className="font-body ml-auto rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-forest">
                  Live now
                </span>
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {AREAS.map((area) => {
                  const selected = area.name === from || area.name === to;
                  return (
                    <li key={area.name}>
                      <button
                        type="button"
                        onClick={() => setTo(area.name)}
                        className={cn(
                          "font-body inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[13px] transition-colors",
                          selected
                            ? "border-forest bg-forest text-white"
                            : "border-slate-900/10 bg-white text-ink hover:border-forest/40",
                        )}
                      >
                        <MapPin className={cn("size-3", selected ? "text-leaf" : "text-forest")} />
                        {area.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <p className="font-body mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-white/60">
              Also live in
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {CITIES.map(({ name }) => {
                const selected = name === from || name === to;
                return (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => {
                        // Our set intercity prices start in Accra.
                        if (name !== "Accra") setFrom("Accra");
                        setTo(name);
                      }}
                      className={cn(
                        "font-body inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-colors",
                        selected
                          ? "border-leaf bg-leaf text-ink"
                          : "border-white/25 text-white/85 hover:border-leaf/60",
                      )}
                    >
                      <MapPin className={cn("size-3.5", !selected && "text-leaf")} />
                      {name}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="font-body mt-4 text-xs text-white/60">
              Place not listed? Message us and we&apos;ll tell you if we can reach it.
            </p>
          </Reveal>

          <Reveal delay={1}>
            <div className="rounded-[1.5rem] bg-[#0d2f2e] p-5 text-white shadow-[0_30px_70px_rgb(0_0_0/0.35)] ring-1 ring-white/10 sm:p-6">
              <h3 className="font-display text-lg font-medium">Estimate a delivery</h3>
              <p className="font-body mt-1 text-xs text-white/55">Within {SERVICE_CITY}, or between cities</p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-body text-xs text-white/60">Pick up in</span>
                  <select value={from} onChange={(e) => setFrom(e.target.value)} className={cn(selectClass, "mt-1.5")}>
                    <PlaceOptions />
                  </select>
                </label>
                <label className="block">
                  <span className="font-body text-xs text-white/60">Deliver to</span>
                  <select value={to} onChange={(e) => setTo(e.target.value)} className={cn(selectClass, "mt-1.5")}>
                    <PlaceOptions />
                  </select>
                </label>
              </div>

              <fieldset className="mt-4">
                <legend className="font-body text-xs text-white/60">Parcel size</legend>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSize(s.id)}
                      aria-pressed={size === s.id}
                      title={s.hint}
                      className={cn(
                        "font-display h-11 rounded-xl border px-2 text-center text-sm font-medium transition-colors",
                        size === s.id
                          ? "border-leaf bg-leaf text-ink"
                          : "border-white/15 bg-white/5 text-white hover:border-white/30",
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <p className="font-body mt-1.5 text-[11px] text-white/45">
                  {SIZES.find((s) => s.id === size)?.hint}
                </p>
              </fieldset>

              {result ? (
                <div className="mt-4 rounded-2xl bg-white/[0.06] p-4" aria-live="polite">
                  <div className="flex items-center gap-2 text-xs text-white/60">
                    <Bike className="size-4 text-leaf" />
                    {result.km === null
                      ? "Between cities · door to door"
                      : result.km >= 1
                        ? `By rider · about ${Math.round(result.km)} km`
                        : "By rider · same area"}
                  </div>
                  <p className="font-display mt-1.5 text-[2rem] font-medium leading-none text-leaf">
                    GH₵ {result.low}
                    {result.high > result.low && <span className="text-white/40"> – </span>}
                    {result.high > result.low && result.high}
                  </p>
                  <p className="font-body mt-2 text-xs text-white/50">
                    Estimate only. We confirm the exact price on WhatsApp before pickup.
                  </p>
                </div>
              ) : (
                <p className="font-body mt-4 rounded-2xl bg-white/[0.06] p-4 text-sm text-white/75" aria-live="polite">
                  We&apos;ll quote this route on WhatsApp before pickup.
                </p>
              )}

              <Link
                href={bookHref}
                className="font-display mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f]"
              >
                Book this delivery
                <ArrowRight className="size-4" strokeWidth={2.25} />
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
