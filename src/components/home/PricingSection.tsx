"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ArrowRight, ChevronDown, Package } from "lucide-react";
import Link from "next/link";
import { BOOKING_PATH, whatsappLink } from "@/lib/landing-contact";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";
import { ACCRA_AREAS, isBusyNow, zonePrice } from "@/lib/accra-zones";
import { currentPricing, HOME_RANGE, routePrice, usePricing, withinAccraOf, type DeliveryPricing } from "@/lib/delivery-pricing";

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
export const placeLabel = (place: string) => (isCity(place) || place.endsWith(`, ${SERVICE_CITY}`) ? place : `${place}, ${SERVICE_CITY}`);

/** Options for a place picker: areas of Sekondi-Takoradi, then the other cities. */
export function PlaceOptions() {
  return (
    <>
      <optgroup label={SERVICE_CITY}>
        {AREAS.map((a) => (
          <option key={a.name}>{a.name}</option>
        ))}
      </optgroup>
      <optgroup label="Accra">
        {ACCRA_AREAS.map((name) => (
          <option key={name} value={`${name}, Accra`}>
            {name}
          </option>
        ))}
        <option value="Accra">Other area in Accra</option>
      </optgroup>
      <optgroup label="Other cities">
        {CITIES.filter((c) => c.name !== "Accra").map((c) => (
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
  { name: "European Town", lat: 4.892, lng: -1.752 },
  { name: "New Takoradi", lat: 4.886, lng: -1.738 },
  { name: "East Tanokrom", lat: 4.905, lng: -1.76 },
  { name: "West Tanokrom", lat: 4.907, lng: -1.77 },
  { name: "Ntankoful", lat: 4.906, lng: -1.806 },
  { name: "Apollo", lat: 4.899, lng: -1.768 },
] as const;

export const SIZES = [
  { id: "small", label: "Small", hint: "Phone, clothes, documents" },
  { id: "medium", label: "Medium", hint: "Shoebox, food order" },
  { id: "large", label: "Large", hint: "Carton, small appliance" },
] as const;

export type SizeId = (typeof SIZES)[number]["id"];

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

/**
 * Price between two places, or null when we have no set price (we quote it on
 * WhatsApp). Inside Sekondi-Takoradi it is one range for every area and size;
 * between cities it is a range for a standard parcel from Accra.
 */
export function estimate(
  fromArea: string,
  toArea: string,
  size: SizeId,
  p: DeliveryPricing = currentPricing(),
): { km: number | null; low: number; high: number; busy?: boolean } | null {
  const fromCity = cityOf(fromArea);
  const toCity = cityOf(toArea);
  const from = AREAS.find((a) => a.name === fromArea);
  const to = AREAS.find((a) => a.name === toArea);
  const km = from && to ? roadKm(from, to) : null;
  // A price the team set for this exact route comes first.
  const fixed = routePrice(p, fromArea, toArea, size);
  if (fixed !== null) return { km, low: fixed, high: fixed };
  // Accra, Tema and Kasoa: the published zone prices.
  const zone = p.zones ? zonePrice(p.zones, fromArea, toArea) : null;
  if (zone) return { km: zone.km, low: zone.range[0], high: zone.range[1], busy: zone.busy };
  if (fromCity === "Accra" && toCity === "Accra") {
    const [low, high] = withinAccraOf(p);
    return { km: null, low, high };
  }
  if (fromCity || toCity) {
    // The intercity prices are for a standard parcel sent from Accra.
    if (fromCity !== "Accra" || size === "large") return null;
    const range = AREAS.some((a) => a.name === toArea) ? p.accraToHome : toCity ? p.fromAccra[toCity] : undefined;
    return range ? { km: null, low: range[0], high: range[1] } : null;
  }
  if (km === null) return null;
  const busy = p.zones && isBusyNow(p.zones.busy) ? p.zones.busy.extra : null;
  return { km, low: HOME_RANGE[0] + (busy?.[0] ?? 0), high: HOME_RANGE[1] + (busy?.[1] ?? 0), busy: busy !== null };
}

/* ------------------------------------------------------------------------ */

const selectClass =
  "font-display h-14 w-full cursor-pointer appearance-none truncate rounded-xl border border-slate-900/12 bg-white pl-4 pr-10 text-base font-medium text-ink outline-none transition-colors hover:border-forest/50 focus:border-forest focus:ring-2 focus:ring-forest/20";

const priceText = ([low, high]: readonly [number, number]) => (high > low ? `${low} – ${high}` : `${low}`);

/** Said beside the price: how far, or what kind of trip. */
function tripText(from: string, to: string, km: number | null) {
  if (km !== null) return km >= 1 ? `About ${Number(km.toFixed(1))} km by rider` : "Same area, by rider";
  const city = cityOf(from);
  return city !== null && city === cityOf(to) ? "Door to door" : "Between cities, door to door";
}

/**
 * What a delivery costs: a calculator for any two places, then the price list
 * itself. Picking a city in the list fills in the calculator. Every number comes
 * from the prices the team sets in admin; other routes are quoted on WhatsApp.
 */
export function PricingSection() {
  const [from, setFrom] = useState<string>("Market Circle");
  const [to, setTo] = useState<string>("Anaji");
  const [size, setSize] = useState<SizeId>("small");
  const calculator = useRef<HTMLDivElement>(null);

  const pricing = usePricing();
  const result = useMemo(
    // "Other area in Accra" has no price of its own: we send it.
    () => (to === "Accra" && pricing.zones ? null : estimate(from, to, size, pricing)),
    [from, to, size, pricing],
  );

  const bookHref = `${BOOKING_PATH}?${new URLSearchParams({ from, to, size }).toString()}`;

  const zones = pricing.zones ?? null;
  // Prices from Accra: inside the city, to our home city, then everywhere else.
  const fromAccra: { label: string; to: string; range?: readonly [number, number] }[] = [
    ...(zones ? [] : [{ label: "Within Accra", to: "Accra", range: withinAccraOf(pricing) }]),
    { label: SERVICE_CITY, to: "Market Circle", range: pricing.accraToHome },
    ...CITIES.filter((c) => c.name !== "Accra").map((c) => ({ label: c.name, to: c.name, range: zones?.prices[c.name] ?? pricing.fromAccra[c.name] })),
  ];

  function pickFromAccra(place: string, pickup = "Accra") {
    setFrom(pickup);
    setTo(place);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    calculator.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  }

  return (
    <section id="pricing" className="scroll-mt-16 bg-ink text-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        <Reveal>
          <h2 className="font-display text-balance text-[clamp(2rem,4.4vw,3.1rem)] font-medium leading-[1.1] tracking-[-0.02em]">
            Know the price before you book
          </h2>
          <p className="font-body mt-4 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
            Choose where the parcel starts and where it is going. Within {SERVICE_CITY}, a delivery costs
            GH₵ {HOME_RANGE[0]} to {HOME_RANGE[1]}.
          </p>
        </Reveal>

        {/* Calculator */}
        <Reveal delay={1} className="mt-9 sm:mt-12">
          <div ref={calculator} className="grid overflow-hidden rounded-[1.75rem] bg-white text-ink lg:grid-cols-[1.45fr_1fr]">
            <div className="p-5 sm:p-8 lg:p-10">
              <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <PlaceSelect label="Pick up in" value={from} onChange={setFrom} />
                <button
                  type="button"
                  onClick={() => {
                    setFrom(to);
                    setTo(from);
                  }}
                  aria-label="Swap pick up and delivery"
                  title="Swap"
                  className="flex size-11 items-center justify-center justify-self-center rounded-full bg-mint text-forest transition-colors hover:bg-leaf hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest sm:mb-1.5"
                >
                  <ArrowLeftRight className="size-4 rotate-90 sm:rotate-0" strokeWidth={2.25} />
                </button>
                <PlaceSelect label="Deliver to" value={to} onChange={setTo} />
              </div>

              <fieldset className="mt-7">
                <legend className="font-body text-sm text-ink/70">Parcel size</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {SIZES.map((s, i) => {
                    const on = size === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSize(s.id)}
                        aria-pressed={on}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest sm:flex-col sm:items-start sm:gap-2 sm:p-4",
                          on ? "border-forest bg-mint ring-1 ring-forest" : "border-slate-900/12 hover:border-forest/50",
                        )}
                      >
                        {/* The box grows with the parcel. */}
                        <span className="flex size-9 shrink-0 items-center justify-center sm:justify-start">
                          <Package className={cn("text-forest", ["size-5", "size-7", "size-9"][i])} strokeWidth={1.75} aria-hidden />
                        </span>
                        <span>
                          <span className="font-display block text-base font-medium">{s.label}</span>
                          <span className="font-body block text-[13px] leading-snug text-ink/70">{s.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <div className="flex flex-col bg-leaf p-5 sm:p-8 lg:p-10">
              <div aria-live="polite">
                <p className="font-display text-base font-medium leading-snug">
                  {from === to ? `Within ${from}` : `${from} to ${to}`}
                </p>
                {result ? (
                  <>
                    <p className="font-display mt-4 whitespace-nowrap text-[clamp(2.75rem,6vw,4rem)] font-medium leading-none tracking-[-0.03em] tabular-nums">
                      <span className="mr-1.5 text-[0.45em] tracking-normal">GH₵</span>
                      {priceText([result.low, result.high])}
                    </p>
                    <p className="font-body mt-4 text-sm text-ink/80">{tripText(from, to, result.km)}{result.busy ? ". Busy-hours price" : ""}</p>
                  </>
                ) : (
                  <p className="font-display mt-4 text-2xl font-medium leading-snug">We&apos;ll send you the price on WhatsApp</p>
                )}
              </div>
              <div className="mt-8 lg:mt-auto lg:pt-10">
                <Link
                  href={bookHref}
                  className="font-display inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-base font-semibold text-white transition-colors hover:bg-[#0d2f2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Book this delivery
                  <ArrowRight className="size-4" strokeWidth={2.25} />
                </Link>
                <p className="font-body mt-3 text-center text-[13px] text-ink/80">We confirm the exact price before pickup.</p>
              </div>
            </div>
          </div>
        </Reveal>

        {/* Price list */}
        <div className="mt-14 grid gap-12 sm:mt-20 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <h3 className="font-display text-xl font-medium sm:text-2xl">Within {SERVICE_CITY}</h3>
            <p className="font-body mt-1.5 text-sm text-white/70">For any parcel size, in GH₵.</p>
            <p className="font-display mt-5 border-t border-white/25 pt-5 text-[clamp(2.5rem,5vw,3.5rem)] font-medium leading-none tracking-[-0.03em] tabular-nums text-leaf">
              {priceText(HOME_RANGE)}
            </p>
            <p className="font-body mt-6 text-sm text-white/70">Areas we cover</p>
            <ul className="mt-2 columns-2 gap-x-8">
              {AREAS.map((a) => (
                <li key={a.name} className="font-body break-inside-avoid border-b border-white/12 py-2.5 text-[15px]">
                  {a.name}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={1}>
            <h3 className="font-display text-xl font-medium sm:text-2xl">From Accra</h3>
            <p className="font-body mt-1.5 text-sm text-white/70">For a small or medium parcel, in GH₵. Choose a city to book it.</p>
            <ul className="mt-5 border-t border-white/25 sm:columns-2 sm:gap-x-8">
              {fromAccra.map((row) => {
                const on = from === "Accra" && to === row.to;
                return (
                  <li key={row.label} className="break-inside-avoid border-b border-white/12">
                    <button
                      type="button"
                      onClick={() => pickFromAccra(row.to)}
                      aria-pressed={on}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left transition-colors hover:text-leaf focus-visible:outline-2 focus-visible:outline-leaf",
                        on && "text-leaf",
                      )}
                    >
                      <span className="font-body text-[15px]">{row.label}</span>
                      <span className={cn("font-display whitespace-nowrap tabular-nums", row.range ? "text-base font-medium" : "text-sm text-white/70")}>
                        {row.range ? priceText(row.range) : "Ask us"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="font-body mt-5 text-sm leading-relaxed text-white/70">
              Going somewhere else?{" "}
              <a
                href={whatsappLink("Hello Parcela, do you deliver to this place, and how much is it?")}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-leaf underline underline-offset-4"
              >
                Ask us on WhatsApp
              </a>
            </p>
          </Reveal>
        </div>

        {zones && (
          <Reveal className="mt-14 sm:mt-20">
            <h3 className="font-display text-xl font-medium sm:text-2xl">Within Accra</h3>
            <p className="font-body mt-1.5 max-w-xl text-sm text-white/70">
              For any parcel size, in GH₵, picked up in {zones.pickup}. For another pickup area, use the calculator above.
              {zones.busy.on && ` Busy hours cost GH₵ ${zones.busy.extra[0]} to ${zones.busy.extra[1]} more.`}
            </p>
            <div className="mt-5 grid gap-x-12 gap-y-8 border-t border-white/25 pt-5 sm:grid-cols-2 lg:grid-cols-3">
              {zones.groups.map((g) => (
                <div key={g.name}>
                  <h4 className="font-display text-sm font-medium text-leaf">{g.name}</h4>
                  <ul className="mt-1">
                    {g.places
                      .filter((place) => zones.prices[place])
                      .map((place) => (
                        <li key={place} className="border-b border-white/12">
                          <button
                            type="button"
                            onClick={() => pickFromAccra(isCity(place) ? place : `${place}, Accra`, `${zones.pickup}, Accra`)}
                            className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left transition-colors hover:text-leaf focus-visible:outline-2 focus-visible:outline-leaf"
                          >
                            <span className="font-body text-[15px]">{place}</span>
                            <span className="font-display whitespace-nowrap text-base font-medium tabular-nums">{priceText(zones.prices[place]!)}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}

function PlaceSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block min-w-0">
      <span className="font-body text-sm text-ink/70">{label}</span>
      <span className="relative mt-2 block">
        <select value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
          <PlaceOptions />
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink/60" aria-hidden />
      </span>
    </label>
  );
}
