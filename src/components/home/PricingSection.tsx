"use client";

import { useMemo, useState } from "react";
import { Bike, Bus, MapPin, ArrowRight } from "lucide-react";
import Link from "next/link";
import { BOOKING_PATH } from "@/lib/landing-contact";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------------ */
/* PLACEHOLDER DATA: replace the cities and rates below with Parcela's real  */
/* coverage and prices before going live. Everything else reads from these. */
/* ------------------------------------------------------------------------ */

/** Cities served, with coordinates used to estimate road distance. */
export const CITIES = [
  { name: "Accra", lat: 5.6037, lng: -0.187 },
  { name: "Tema", lat: 5.6698, lng: -0.0166 },
  { name: "Kumasi", lat: 6.6885, lng: -1.6244 },
  { name: "Takoradi", lat: 4.8845, lng: -1.7554 },
  { name: "Cape Coast", lat: 5.1053, lng: -1.2466 },
  { name: "Koforidua", lat: 6.0941, lng: -0.2591 },
  { name: "Ho", lat: 6.6008, lng: 0.4713 },
  { name: "Sunyani", lat: 7.3349, lng: -2.3123 },
  { name: "Techiman", lat: 7.5909, lng: -1.9395 },
  { name: "Tamale", lat: 9.4008, lng: -0.8393 },
] as const;

export const SIZES = [
  { id: "small", label: "Small", hint: "Phone, clothes, documents" },
  { id: "medium", label: "Medium", hint: "Shoebox, food order" },
  { id: "large", label: "Large", hint: "Carton, small appliance" },
] as const;

export type SizeId = (typeof SIZES)[number]["id"];

/** Prices in GH₵. Same city is flat; between cities is a base plus a rate per road km. */
const RATES: Record<SizeId, { sameCity: number; intercityBase: number; perKm: number }> = {
  small: { sameCity: 20, intercityBase: 35, perKm: 0.12 },
  medium: { sameCity: 30, intercityBase: 50, perKm: 0.18 },
  large: { sameCity: 45, intercityBase: 70, perKm: 0.25 },
};

/** Straight-line distance × 1.3 is a fair stand-in for road distance in Ghana. */
const ROAD_FACTOR = 1.3;

/* ------------------------------------------------------------------------ */

function roadKm(a: (typeof CITIES)[number], b: (typeof CITIES)[number]) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * ROAD_FACTOR;
}

const roundTo5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

export function estimate(fromName: string, toName: string, size: SizeId) {
  const from = CITIES.find((c) => c.name === fromName);
  const to = CITIES.find((c) => c.name === toName);
  if (!from || !to) return null;
  const rate = RATES[size];
  if (from.name === to.name) {
    return { sameCity: true, km: 0, low: rate.sameCity, high: roundTo5(rate.sameCity * 1.2) };
  }
  const km = roadKm(from, to);
  const price = rate.intercityBase + km * rate.perKm;
  return { sameCity: false, km, low: roundTo5(price * 0.9), high: roundTo5(price * 1.1) };
}

const selectClass =
  "font-body h-12 w-full appearance-none rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white outline-none transition-colors focus:border-leaf focus:ring-2 focus:ring-leaf/20 [&>option]:text-ink";

/**
 * Where we deliver + price estimate: city list on the left, and a calculator
 * on the right that sends the chosen route to WhatsApp for a confirmed price.
 */
export function PricingSection() {
  const [from, setFrom] = useState<string>("Accra");
  const [to, setTo] = useState<string>("Accra");
  const [size, setSize] = useState<SizeId>("small");

  const result = useMemo(() => estimate(from, to, size), [from, to, size]);

  const bookHref = `${BOOKING_PATH}?${new URLSearchParams({ from, to, size }).toString()}`;

  return (
    <section id="pricing" className="scroll-mt-24 bg-[#f3f8f2]">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-16">
        <Reveal>
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-forest">
            Coverage and pricing
          </p>
          <h2 className="font-display mt-4 text-[clamp(1.9rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.02em] text-ink">
            Where we deliver, and what it costs
          </h2>
          <p className="font-body mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Riders deliver within each city. Between cities, your order rides the bus with a
            rider at each end. Pick a route to see an estimate.
          </p>

          <ul className="mt-8 flex flex-wrap gap-2">
            {CITIES.map((city) => {
              const selected = city.name === from || city.name === to;
              return (
                <li key={city.name}>
                  <button
                    type="button"
                    onClick={() => setTo(city.name)}
                    className={cn(
                      "font-body inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors",
                      selected
                        ? "border-forest bg-forest text-white"
                        : "border-slate-900/10 bg-white text-ink hover:border-forest/40",
                    )}
                  >
                    <MapPin className={cn("size-3.5", selected ? "text-leaf" : "text-forest")} />
                    {city.name}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="font-body mt-4 text-xs text-muted">
            Not on the list? Message us. We may still cover your area.
          </p>
        </Reveal>

        <Reveal delay={1}>
          <div className="rounded-[1.5rem] bg-ink p-6 text-white shadow-[0_30px_70px_rgb(19_63_62/0.3)] sm:p-8">
            <h3 className="font-display text-lg font-medium">Estimate a delivery</h3>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="font-body text-xs text-white/60">Pick up in</span>
                <select value={from} onChange={(e) => setFrom(e.target.value)} className={cn(selectClass, "mt-1.5")}>
                  {CITIES.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-body text-xs text-white/60">Deliver to</span>
                <select value={to} onChange={(e) => setTo(e.target.value)} className={cn(selectClass, "mt-1.5")}>
                  {CITIES.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <fieldset className="mt-5">
              <legend className="font-body text-xs text-white/60">Parcel size</legend>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSize(s.id)}
                    aria-pressed={size === s.id}
                    className={cn(
                      "rounded-xl border px-2 py-2.5 text-center transition-colors",
                      size === s.id
                        ? "border-leaf bg-leaf text-ink"
                        : "border-white/15 bg-white/5 text-white hover:border-white/30",
                    )}
                  >
                    <span className="font-display block text-sm font-medium">{s.label}</span>
                    <span
                      className={cn(
                        "font-body mt-0.5 hidden text-[11px] leading-tight sm:block",
                        size === s.id ? "text-ink/70" : "text-white/50",
                      )}
                    >
                      {s.hint}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            {result && (
              <div className="mt-6 rounded-2xl bg-white/[0.06] p-5" aria-live="polite">
                <div className="flex items-center gap-2 text-xs text-white/60">
                  {result.sameCity ? (
                    <>
                      <Bike className="size-4 text-leaf" /> Same city, by rider
                    </>
                  ) : (
                    <>
                      <Bus className="size-4 text-leaf" /> Between cities, by bus · about{" "}
                      {Math.round(result.km / 10) * 10} km
                    </>
                  )}
                </div>
                <p className="font-display mt-2 text-[2.25rem] font-medium leading-none text-leaf">
                  GH₵ {result.low}
                  <span className="text-white/40"> – </span>
                  {result.high}
                </p>
                <p className="font-body mt-2 text-xs text-white/50">
                  Estimate only. We confirm the exact price on WhatsApp before pickup.
                </p>
              </div>
            )}

            <Link
              href={bookHref}
              className="font-display mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f]"
            >
              Book this delivery
              <ArrowRight className="size-4" strokeWidth={2.25} />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
