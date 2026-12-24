/**
 * Accra zone prices: a price range per place, picked up in Kaneshie. Set in
 * admin as a draft and used for orders only once published. They are kept out
 * of the public price list, so the website never shows them.
 *
 * Another pickup in Accra is priced by road distance, with a rule worked out
 * from the Kaneshie prices. Keep in step with src/lib/accra-zones.ts.
 */
import { matchCity } from './delivery-cities';

export const ACCRA_PICKUP = 'Kaneshie';

export type AccraZone = { id: string; name: string; group: 'Central' | 'Outer'; places: string[] };

export const ACCRA_ZONES: AccraZone[] = [
  {
    id: 'central',
    name: 'Central',
    group: 'Central',
    places: [
      'Osu',
      'Labone',
      'Cantonments',
      'Airport Residential',
      'Dzorwulu',
      'Adabraka',
      'East Legon',
      'Okponglo',
      'American House',
      'Adjiringanor',
      'Kanda Estate',
      'Kokomlemle',
      'Kaneshie',
      'Korle Gonno',
      'Korle-Bu',
    ],
  },
  {
    id: 'north',
    name: 'North',
    group: 'Outer',
    places: ['Madina', 'Legon', 'Haatso', 'Achimota', 'Adenta', 'Dome', 'Kwabenya', 'Oyarifa', 'Ashaley Botwe'],
  },
  { id: 'east', name: 'East', group: 'Outer', places: ['Spintex', 'Baatsona', 'Teshie', 'Nungua', 'Sakumono'] },
  { id: 'tema', name: 'Tema', group: 'Outer', places: ['Tema', 'Tema Communities 1–25', 'Ashaiman'] },
  {
    id: 'west',
    name: 'West',
    group: 'Outer',
    places: ['Dansoman', 'Darkuman', 'Gbawe', 'Kasoa', 'Weija', 'Bortianor', 'Amasaman', 'Pokuase'],
  },
];

export const ACCRA_PLACES = ACCRA_ZONES.flatMap((z) => z.places);

/** Rough centre of each place [lat, lng], for distances. */
export const ACCRA_COORDS: Record<string, [number, number]> = {
  Osu: [5.556, -0.182],
  Labone: [5.564, -0.171],
  Cantonments: [5.575, -0.169],
  'Airport Residential': [5.601, -0.178],
  Dzorwulu: [5.608, -0.201],
  Adabraka: [5.564, -0.21],
  'East Legon': [5.635, -0.16],
  Okponglo: [5.64, -0.177],
  'American House': [5.642, -0.153],
  Adjiringanor: [5.651, -0.132],
  'Kanda Estate': [5.58, -0.205],
  Kokomlemle: [5.578, -0.212],
  Kaneshie: [5.565, -0.238],
  'Korle Gonno': [5.534, -0.235],
  'Korle-Bu': [5.537, -0.229],
  Madina: [5.683, -0.166],
  Legon: [5.651, -0.187],
  Haatso: [5.675, -0.198],
  Achimota: [5.62, -0.225],
  Adenta: [5.709, -0.162],
  Dome: [5.65, -0.235],
  Kwabenya: [5.68, -0.24],
  Oyarifa: [5.748, -0.17],
  'Ashaley Botwe': [5.668, -0.138],
  Spintex: [5.634, -0.108],
  Baatsona: [5.623, -0.115],
  Teshie: [5.586, -0.1],
  Nungua: [5.602, -0.078],
  Sakumono: [5.615, -0.06],
  Tema: [5.669, -0.017],
  'Tema Communities 1–25': [5.67, 0],
  Ashaiman: [5.694, -0.031],
  Dansoman: [5.547, -0.262],
  Darkuman: [5.58, -0.255],
  Gbawe: [5.584, -0.304],
  Kasoa: [5.534, -0.42],
  Weija: [5.559, -0.333],
  Bortianor: [5.523, -0.36],
  Amasaman: [5.702, -0.301],
  Pokuase: [5.695, -0.278],
};

/** Road km between two places (straight line × 1.3), to the nearest half km. */
export function roadKmBetween(a: string, b: string): number | null {
  const p = ACCRA_COORDS[a];
  const q = ACCRA_COORDS[b];
  if (!p || !q) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(q[0] - p[0]) / 2) ** 2 + Math.cos(rad(p[0])) * Math.cos(rad(q[0])) * Math.sin(rad(q[1] - p[1]) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.round(km * 2) / 2;
}

/** Price range by place name (GHS). */
export type Range = [number, number];
export type ZonePrices = Record<string, Range>;

/** Busy hours (Ghana time): every price goes up by extra [low, high]. */
export type BusyHours = { on: boolean; weekdaysOnly: boolean; windows: { from: string; to: string }[]; extra: Range };

export const DEFAULT_BUSY: BusyHours = {
  on: true,
  weekdaysOnly: true,
  windows: [
    { from: '07:00', to: '09:00' },
    { from: '16:00', to: '19:00' },
  ],
  extra: [2, 5],
};

export type AccraZonesState = {
  draft: ZonePrices;
  live: ZonePrices;
  busyDraft: BusyHours;
  busyLive: BusyHours;
  publishedAt?: string;
  publishedBy?: string;
  draftBy?: string;
  draftAt?: string;
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const BY_KEY = new Map(ACCRA_PLACES.map((p) => [squash(p), p]));

/**
 * The zone place a typed place means: "Spintex, Accra" -> "Spintex",
 * "Tema Community 5" -> "Tema Communities 1–25", "Korle Bu" -> "Korle-Bu".
 */
export function zonePlaceOf(text: string): string | undefined {
  const first = text.split(',')[0]?.trim() ?? '';
  if (!first) return undefined;
  if (/^(tema\s*)?comm(unity|unities)?\.?\s*\d+/i.test(first)) return 'Tema Communities 1–25';
  const key = squash(first);
  if (BY_KEY.has(key)) return BY_KEY.get(key);
  if (key === 'ashalebotwe') return 'Ashaley Botwe';
  if (key === 'korlebuteachinghospital') return 'Korle-Bu';
  return undefined;
}

function amount(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 && n <= 5000 ? Math.round(n * 100) / 100 : null;
}

/** Keeps only known places with a sensible range. A single number means low = high. */
export function cleanZonePrices(input: unknown): ZonePrices {
  const out: ZonePrices = {};
  if (!input || typeof input !== 'object') return out;
  for (const [name, v] of Object.entries(input as Record<string, unknown>)) {
    const placeName = BY_KEY.get(squash(name));
    if (!placeName) continue;
    const pair = Array.isArray(v)
      ? [amount(v[0]), amount(v[1])]
      : v && typeof v === 'object'
        ? [amount((v as Record<string, unknown>).low), amount((v as Record<string, unknown>).high)]
        : [amount(v), amount(v)];
    const lo = pair[0] ?? pair[1];
    const hi = pair[1] ?? pair[0];
    if (lo == null || hi == null) continue;
    out[placeName] = lo <= hi ? [lo, hi] : [hi, lo];
  }
  return out;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Keeps sensible busy hours: up to 6 windows, an extra of 0 to 100. */
export function cleanBusy(input: unknown, fallback: BusyHours = DEFAULT_BUSY): BusyHours {
  if (!input || typeof input !== 'object') return fallback;
  const b = input as Record<string, unknown>;
  const windows = (Array.isArray(b.windows) ? b.windows : [])
    .map((w) => (w && typeof w === 'object' ? (w as Record<string, unknown>) : {}))
    .filter((w) => typeof w.from === 'string' && typeof w.to === 'string' && HHMM.test(w.from) && HHMM.test(w.to) && w.from < w.to)
    .slice(0, 6)
    .map((w) => ({ from: w.from as string, to: w.to as string }));
  const n = (v: unknown, d: number) => {
    const x = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(x) && x >= 0 && x <= 100 ? Math.round(x * 100) / 100 : d;
  };
  const e = Array.isArray(b.extra) ? b.extra : [];
  const lo = n(e[0], fallback.extra[0]);
  const hi = n(e[1], fallback.extra[1]);
  return {
    on: b.on === true,
    weekdaysOnly: b.weekdaysOnly !== false,
    windows,
    extra: lo <= hi ? [lo, hi] : [hi, lo],
  };
}

/** Is it busy hours now? Ghana is on GMT all year, so UTC time is Ghana time. */
export function isBusyNow(busy: BusyHours, now = new Date()): boolean {
  if (!busy.on || !busy.windows.length) return false;
  const day = now.getUTCDay();
  if (busy.weekdaysOnly && (day === 0 || day === 6)) return false;
  const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  return busy.windows.some((w) => hhmm >= w.from && hhmm < w.to);
}

export function cleanZonesState(input: unknown): AccraZonesState {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return {
    draft: cleanZonePrices(s.draft),
    live: cleanZonePrices(s.live),
    busyDraft: cleanBusy(s.busyDraft),
    busyLive: cleanBusy(s.busyLive, { ...DEFAULT_BUSY, on: false }),
    publishedAt: str(s.publishedAt),
    publishedBy: str(s.publishedBy),
    draftAt: str(s.draftAt),
    draftBy: str(s.draftBy),
  };
}

/** price ≈ base + perKm × km, for the low and the high end, from the Kaneshie prices. */
export type DistanceRule = { low: { base: number; perKm: number }; high: { base: number; perKm: number }; min: number };

function fit(points: [number, number][]) {
  const n = points.length;
  const mx = points.reduce((t, [x]) => t + x, 0) / n;
  const my = points.reduce((t, [, y]) => t + y, 0) / n;
  const sxx = points.reduce((t, [x]) => t + (x - mx) ** 2, 0);
  if (n < 2 || sxx < 1) {
    // Too few distances to draw a line: price per km from the average.
    const perKm = mx > 0 ? my / mx : 0;
    return { base: 0, perKm: Math.round(perKm * 100) / 100 };
  }
  const sxy = points.reduce((t, [x, y]) => t + (x - mx) * (y - my), 0);
  let perKm = Math.max(0, sxy / sxx);
  let base = my - perKm * mx;
  if (base < 0) {
    base = 0;
    perKm = my / mx;
  }
  return { base: Math.round(base * 100) / 100, perKm: Math.round(perKm * 100) / 100 };
}

/** The distance rule from the prices set for Kaneshie pickups; null with no prices. */
export function distanceRule(prices: ZonePrices): DistanceRule | null {
  const rows = Object.entries(prices)
    .map(([place, r]) => [roadKmBetween(ACCRA_PICKUP, place), r] as const)
    .filter((x): x is readonly [number, Range] => x[0] != null);
  if (!rows.length) return null;
  return {
    low: fit(rows.map(([km, r]) => [km, r[0]])),
    high: fit(rows.map(([km, r]) => [km, r[1]])),
    min: Math.min(...rows.map(([, r]) => r[0])),
  };
}

const toFive = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** A price range for a distance, rounded to GHS 5. */
export function rangeForKm(rule: DistanceRule, km: number): Range {
  const lo = toFive(Math.max(rule.min, rule.low.base + rule.low.perKm * km));
  const hi = toFive(Math.max(rule.min, rule.high.base + rule.high.perKm * km));
  return [lo, Math.max(lo, hi)];
}

/**
 * The published price range for an Accra delivery, or null.
 * Pickup in Kaneshie (or an Accra place we don't know): the drop-off's price.
 * Pickup at another of our places: worked out from the road distance.
 */
export function zonePriceFor(
  live: ZonePrices,
  fromPlace: string,
  toPlace: string,
  busy?: BusyHours,
  now = new Date(),
): Range | null {
  const base = basePriceFor(live, fromPlace, toPlace);
  if (!base || !busy || !isBusyNow(busy, now)) return base;
  return [base[0] + busy.extra[0], base[1] + busy.extra[1]];
}

function basePriceFor(live: ZonePrices, fromPlace: string, toPlace: string): Range | null {
  const pickup = zonePlaceOf(fromPlace);
  if (!pickup && matchCity(fromPlace) !== 'Accra') return null;
  const drop = zonePlaceOf(toPlace);
  if (!drop) return null;
  if (!pickup || pickup === ACCRA_PICKUP) return live[drop] ?? null;
  const rule = distanceRule(live);
  const km = roadKmBetween(pickup, drop);
  return rule && km != null ? rangeForKm(rule, km) : null;
}
