/**
 * Delivery prices the team sets in admin: the city grid (by distance and parcel
 * size), the price cap, fixed prices for chosen routes, and intercity ranges.
 * The booking pages read these to show customers the price.
 */
import { matchCity } from './delivery-cities';

export type SizePrices = { small: number; medium: number; large: number };

export type DeliveryPricing = {
  /** Distance bands in km: up to bands[0], up to bands[1], then over. */
  bandsKm: [number, number];
  grid: { small: [number, number, number]; medium: [number, number, number]; large: [number, number, number] };
  maxPrice: number;
  /** A fixed price between two places (either way round). Missing sizes use the grid. */
  routes: { from: string; to: string; small: number | null; medium: number | null; large: number | null }[];
  /** Accra to an area of the home city. */
  accraToHome: [number, number];
  /** Pickup and drop-off both in Accra. */
  withinAccra: [number, number];
  /** Accra to another city: price range for a standard parcel. */
  fromAccra: Record<string, [number, number]>;
};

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
    'Cape Coast': [50, 60],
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

const MAX = 5000;

function price(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > MAX) return fallback;
  return Math.round(n * 100) / 100;
}
function optionalPrice(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 && n <= MAX ? Math.round(n * 100) / 100 : null;
}
const place = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 80) : '');
function range(v: unknown, fallback: [number, number]): [number, number] {
  if (!Array.isArray(v) || v.length !== 2) return fallback;
  const lo = price(v[0], fallback[0]);
  const hi = price(v[1], fallback[1]);
  return lo <= hi ? [lo, hi] : [hi, lo];
}
function row(v: unknown, fallback: [number, number, number]): [number, number, number] {
  const a = Array.isArray(v) ? v : [];
  return [price(a[0], fallback[0]), price(a[1], fallback[1]), price(a[2], fallback[2])];
}

/** Cleans prices sent from admin (or stored), keeping only sensible values. */
export function cleanPricing(input: unknown): DeliveryPricing {
  const p = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_PRICING;
  const bands = Array.isArray(p.bandsKm) ? p.bandsKm : [];
  const b1 = Math.min(200, Math.max(1, price(bands[0], d.bandsKm[0])));
  const b2 = Math.min(500, Math.max(b1 + 1, price(bands[1], d.bandsKm[1])));
  const grid = (p.grid && typeof p.grid === 'object' ? p.grid : {}) as Record<string, unknown>;
  const routes: DeliveryPricing['routes'] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(p.routes) ? p.routes.slice(0, 400) : []) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    const from = place(x.from);
    const to = place(x.to);
    if (!from || !to) continue;
    const key = [from.toLowerCase(), to.toLowerCase()].sort().join('|');
    if (seen.has(key)) continue;
    const small = optionalPrice(x.small);
    const medium = optionalPrice(x.medium);
    const large = optionalPrice(x.large);
    if (small === null && medium === null && large === null) continue;
    seen.add(key);
    routes.push({ from, to, small, medium, large });
  }
  const fromAccra: Record<string, [number, number]> = {};
  const fa = (p.fromAccra && typeof p.fromAccra === 'object' ? p.fromAccra : d.fromAccra) as Record<string, unknown>;
  for (const [city, r] of Object.entries(fa).slice(0, 60)) {
    const name = place(city);
    if (name && Array.isArray(r)) fromAccra[name] = range(r, [0, 0]);
  }
  return {
    bandsKm: [b1, b2],
    grid: {
      small: row(grid.small, d.grid.small),
      medium: row(grid.medium, d.grid.medium),
      large: row(grid.large, d.grid.large),
    },
    maxPrice: Math.max(1, price(p.maxPrice, d.maxPrice)),
    routes,
    accraToHome: range(p.accraToHome, d.accraToHome),
    withinAccra: range(p.withinAccra, d.withinAccra),
    fromAccra,
  };
}

/** Areas of Sekondi-Takoradi with rough coordinates. Keep in step with AREAS on the website. */
const AREAS: { name: string; lat: number; lng: number }[] = [
  { name: 'Market Circle', lat: 4.897, lng: -1.76 },
  { name: 'Takoradi Harbour', lat: 4.889, lng: -1.744 },
  { name: 'Beach Road', lat: 4.888, lng: -1.748 },
  { name: 'Airport Ridge', lat: 4.895, lng: -1.775 },
  { name: 'Tanokrom', lat: 4.906, lng: -1.765 },
  { name: 'Kwesimintsim', lat: 4.911, lng: -1.778 },
  { name: 'Anaji', lat: 4.918, lng: -1.79 },
  { name: 'Effia', lat: 4.92, lng: -1.755 },
  { name: 'Effiakuma', lat: 4.925, lng: -1.77 },
  { name: 'Apremdo', lat: 4.933, lng: -1.805 },
  { name: 'Fijai', lat: 4.935, lng: -1.73 },
  { name: 'Mpintsin', lat: 4.94, lng: -1.745 },
  { name: 'Ketan', lat: 4.942, lng: -1.723 },
  { name: 'Sekondi', lat: 4.934, lng: -1.709 },
  { name: 'Essikado', lat: 4.95, lng: -1.715 },
  { name: 'Kojokrom', lat: 4.952, lng: -1.728 },
];

/** Places a website checkout can offer: city areas plus both ends of every route price. */
export function pricedPlaces(p: DeliveryPricing): string[] {
  const seen = new Map<string, string>();
  for (const name of [...AREAS.map((a) => a.name), ...p.routes.flatMap((r) => [r.from, r.to])]) {
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

const findArea = (place: string) => {
  const t = place.trim().toLowerCase();
  return AREAS.find((a) => a.name.toLowerCase() === t) ?? AREAS.find((a) => t.startsWith(a.name.toLowerCase()));
};

function roadKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
}

/**
 * The delivery fee from the price list, the same way the website works it out:
 * a route price first, then the city grid. Null when there is no set price
 * (intercity orders and unknown places are quoted by the team).
 */
export function priceFor(
  p: DeliveryPricing,
  fromPlace: string,
  toPlace: string,
  size: 'small' | 'medium' | 'large',
): { low: number; high: number } | null {
  const a = fromPlace.trim().toLowerCase();
  const b = toPlace.trim().toLowerCase();
  const route = p.routes.find((r) => {
    const x = r.from.toLowerCase();
    const y = r.to.toLowerCase();
    return (x === a && y === b) || (x === b && y === a);
  });
  const fixed = route?.[size];
  if (fixed != null) return { low: fixed, high: fixed };
  // Both ends in Accra: the Accra price, whatever the size.
  if (matchCity(fromPlace) === 'Accra' && matchCity(toPlace) === 'Accra') {
    return { low: p.withinAccra[0], high: p.withinAccra[1] };
  }
  const from = findArea(fromPlace);
  const to = findArea(toPlace);
  if (!from || !to) return null;
  const km = roadKm(from, to);
  const band = km <= p.bandsKm[0] ? 0 : km <= p.bandsKm[1] ? 1 : 2;
  const price = Math.min(p.maxPrice, p.grid[size][band]);
  return { low: price, high: price };
}
