"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type { PublicZones } from "@/lib/accra-zones";

/** Delivery prices set by the team in admin. Keep in step with the API's delivery-pricing.ts. */
export type RoutePrice = { from: string; to: string; small: number | null; medium: number | null; large: number | null };

export type DeliveryPricing = {
  /** Distance bands in km: up to bandsKm[0], up to bandsKm[1], then over. */
  bandsKm: [number, number];
  grid: { small: [number, number, number]; medium: [number, number, number]; large: [number, number, number] };
  maxPrice: number;
  /** A fixed price between two places (either way round). Missing sizes use the grid. */
  routes: RoutePrice[];
  /** Accra to an area of Sekondi-Takoradi. */
  accraToHome: [number, number];
  /** Pickup and drop-off both in Accra. Missing from prices saved before it existed. */
  withinAccra?: [number, number];
  /** Accra to another city, for a standard parcel. */
  fromAccra: Record<string, [number, number]>;
  /** The published Accra zone prices. They come before `withinAccra`. */
  zones?: PublicZones | null;
};

/**
 * Inside Sekondi-Takoradi: one range for every area and parcel size (GH₵). Same as the
 * range filled in on the Zone prices page, which the team publishes.
 */
export const HOME_RANGE: readonly [number, number] = [30, 65];

/** Used until the live prices load, and if they can't. */
export const DEFAULT_PRICING: DeliveryPricing = {
  bandsKm: [5, 10],
  grid: { small: [20, 30, 45], medium: [25, 40, 60], large: [35, 55, 80] },
  maxPrice: 80,
  routes: [],
  accraToHome: [50, 65],
  withinAccra: [70, 70],
  fromAccra: {
    Kasoa: [35, 50],
    Winneba: [35, 50],
    "Cape Coast": [50, 60],
    Tarkwa: [50, 65],
    Kumasi: [50, 65],
    Sunyani: [55, 70],
    Koforidua: [45, 60],
    Ho: [50, 65],
    Tamale: [70, 90],
    Bolgatanga: [85, 110],
    Wa: [85, 110],
  },
};

const KEY = "parcela.pricing";
let current: DeliveryPricing = DEFAULT_PRICING;
let loading: Promise<void> | null = null;
const listeners = new Set<(p: DeliveryPricing) => void>();

/** Inside Accra: the saved price, or GHS 70 when none was saved yet. */
export const withinAccraOf = (p: DeliveryPricing): [number, number] => p.withinAccra ?? DEFAULT_PRICING.withinAccra!;

/** The prices in use right now (the live ones once loaded). */
export const currentPricing = () => current;

/** Use new prices everywhere on the page (after admin saves, or once they load). */
export function setPricing(p: DeliveryPricing) {
  // Prices saved in admin come back without the zones: keep the ones we have.
  current = p.zones === undefined ? { ...p, zones: current.zones } : p;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn(current));
}

function load() {
  if (loading) return loading;
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved) current = JSON.parse(saved) as DeliveryPricing;
  } catch {
    /* ignore */
  }
  loading = apiFetch<DeliveryPricing>("/deliveries/pricing")
    .then(setPricing)
    .catch(() => undefined);
  return loading;
}

/** The live delivery prices: re-renders when they load or change. */
export function usePricing(): DeliveryPricing {
  const [p, setP] = useState<DeliveryPricing>(current);
  useEffect(() => {
    listeners.add(setP);
    void load();
    setP(current);
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}

/** A fixed route price, if admin set one for these two places (either way round). */
export function routePrice(p: DeliveryPricing, from: string, to: string, size: "small" | "medium" | "large") {
  const a = from.trim().toLowerCase();
  const b = to.trim().toLowerCase();
  const hit = p.routes.find((r) => {
    const x = r.from.toLowerCase();
    const y = r.to.toLowerCase();
    return (x === a && y === b) || (x === b && y === a);
  });
  return hit?.[size] ?? null;
}
