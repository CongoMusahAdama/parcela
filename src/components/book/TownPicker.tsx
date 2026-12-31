"use client";

import { useState } from "react";
import { estimate, SERVICE_CITY, type SizeId } from "@/components/home/PricingSection";
import { ACCRA_AREAS } from "@/lib/accra-zones";
import { CITY_NAMES, joinPlace, placesIn, splitPlace } from "@/lib/city-places";
import type { DeliveryPricing } from "@/lib/delivery-pricing";
import { cn } from "@/lib/utils";

const OTHER = "__other";
const MAIN_CITIES = [SERVICE_CITY, "Accra"];

const townsIn = (city: string): string[] =>
  city === "Accra" ? ACCRA_AREAS : [...placesIn(city)].sort((a, b) => a.localeCompare(b));

/** Known towns of our home city are saved without the city ("Anaji"); everything else keeps it. */
const toValue = (city: string, town: string) =>
  city === SERVICE_CITY && townsIn(city).includes(town) ? town : joinPlace(city, town);

/** Has both a city and a town. */
export const hasTown = (value: string) => splitPlace(value).place.trim().length >= 2;

/** The town is on our list, not typed in. Typed towns show no price: the team gives it. */
export const isListedTown = (value: string) => {
  const { city, place } = splitPlace(value);
  return townsIn(city).some((t) => t.toLowerCase() === place.trim().toLowerCase());
};

/**
 * City first, then the towns in it with their delivery price. A town that is not
 * listed is typed in, and goes to the team like any other.
 * `from`: where the parcel is collected, so each town shows the price of that trip.
 */
export function TownPicker({
  label,
  value,
  onChange,
  from,
  noPrices,
  size,
  pricing,
  error,
  fieldClass,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  from?: string;
  /** The pickup town was typed in, so no price can be shown. */
  noPrices?: boolean;
  size: SizeId;
  pricing: DeliveryPricing;
  error?: string;
  fieldClass: string;
}) {
  const { city, place } = splitPlace(value);
  const towns = city ? townsIn(city) : [];
  const [typing, setTyping] = useState(place !== "" && !towns.includes(place));
  const other = typing || (place !== "" && !towns.includes(place));

  const priceOf = (town: string) => {
    if (noPrices) return "";
    const to = toValue(city, town);
    // Inside Sekondi-Takoradi the price is the same whichever town it leaves from.
    const start = from ?? (city === SERVICE_CITY ? to : null);
    const p = start ? estimate(start, to, size, pricing) : null;
    return p ? ` · GH₵ ${p.low}${p.high > p.low ? `–${p.high}` : ""}` : "";
  };

  const text = "font-body text-[13px] font-medium text-ink";
  return (
    <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <label className="block">
        <span className={text}>{label}</span>
        <select
          value={city}
          onChange={(e) => {
            setTyping(false);
            onChange(joinPlace(e.target.value, ""));
          }}
          aria-invalid={(error && !city) || undefined}
          className={cn(fieldClass, "mt-1.5", error && !city && "border-danger")}
        >
          <option value="" disabled>
            Choose the city
          </option>
          {MAIN_CITIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
          <optgroup label="Other cities">
            {CITY_NAMES.filter((c) => !MAIN_CITIES.includes(c)).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <label className="block">
        <span className={text}>Town or area</span>
        <select
          value={other ? OTHER : place}
          disabled={!city}
          onChange={(e) => {
            const picked = e.target.value;
            setTyping(picked === OTHER);
            onChange(picked === OTHER ? joinPlace(city, "") : toValue(city, picked));
          }}
          aria-invalid={(error && !other) || undefined}
          className={cn(fieldClass, "mt-1.5 disabled:opacity-60", error && city && !other && "border-danger")}
        >
          <option value="" disabled>
            {city ? "Choose the town" : "Choose the city first"}
          </option>
          {towns.map((t) => (
            <option key={t} value={t}>
              {t}
              {priceOf(t)}
            </option>
          ))}
          <option value={OTHER}>Other: type the name</option>
        </select>
      </label>
      {other && (
        <label className="block sm:col-span-2">
          <span className={text}>Name of the town or area</span>
          <input
            value={place}
            onChange={(e) => onChange(joinPlace(city, e.target.value.replace(/,/g, " ").replace(/^\s+/, "")))}
            maxLength={50}
            autoFocus={place === ""}
            placeholder="Type the name"
            aria-invalid={Boolean(error) || undefined}
            className={cn(fieldClass, "mt-1.5", error && "border-danger")}
          />
          <span className="font-body mt-1.5 block text-xs text-muted">We&apos;ll send you the price for this town before pickup.</span>
        </label>
      )}
      {!error && !from && city !== "" && city !== SERVICE_CITY && (
        <p className="font-body -mt-2 text-xs text-muted sm:col-span-2">You see the price when you choose where it is going.</p>
      )}
      {error && <span className="font-body -mt-2 block text-xs text-danger sm:col-span-2">{error}</span>}
    </div>
  );
}
