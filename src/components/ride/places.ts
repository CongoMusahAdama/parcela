"use client";

import { AREAS } from "@/components/home/PricingSection";
import { splitPlace } from "@/lib/city-places";
import { metresBetween, type LatLng } from "@/components/ride/route";

const CACHE_KEY = "parcela-places-v2";
type Found = { at: LatLng; exact: boolean };

function cache(): Record<string, Found | null> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function remember(key: string, value: Found | null) {
  try {
    const all = cache();
    all[key] = value;
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* private mode: just don't cache */
  }
}

/** Free OpenStreetMap search, Ghana only. One request at a time, as its rules ask. */
let queue: Promise<unknown> = Promise.resolve();
function search(q: string): Promise<LatLng | null> {
  const run = queue.then(async () => {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=gh&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    const list = (await res.json()) as Array<{ lat: string; lon: string }>;
    await new Promise((r) => setTimeout(r, 1100));
    return list[0] ? ([Number(list[0].lat), Number(list[0].lon)] as LatLng) : null;
  });
  queue = run.catch(() => null);
  return run.catch(() => null);
}

/** A known Sekondi-Takoradi area, by name. */
function knownArea(area: string): LatLng | null {
  const name = splitPlace(area).place.toLowerCase().trim();
  const hit = AREAS.find((a) => a.name.toLowerCase() === name) ?? AREAS.find((a) => name.includes(a.name.toLowerCase()));
  return hit ? [hit.lat, hit.lng] : null;
}

/**
 * Where an address is on the map: the street address if the map can find it
 * near the area, otherwise the middle of the area. Null if neither is known.
 */
export async function locate(address: string, area: string): Promise<Found | null> {
  const key = `${address}|${area}`.toLowerCase();
  const stored = cache()[key];
  if (stored !== undefined) return stored;

  const { city, place } = splitPlace(area);
  const where = [place, city || "Sekondi-Takoradi", "Ghana"].filter(Boolean).join(", ");
  const anchor = knownArea(area) ?? (await search(where));
  const exact = address.trim() ? await search(`${address}, ${where}`) : null;
  // Only trust a street match that is close to the area the customer chose.
  const found: Found | null =
    exact && (!anchor || metresBetween(exact, anchor) < 6000) ? { at: exact, exact: true } : anchor ? { at: anchor, exact: false } : null;
  remember(key, found);
  return found;
}
