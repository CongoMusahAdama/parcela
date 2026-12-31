/**
 * Zone prices per city: a price range per place, from the city's pickup point
 * (Kaneshie in Accra, Anaji in Sekondi-Takoradi). Set in admin as a draft and
 * used for orders once published. The website shows the published Accra prices too.
 *
 * Another pickup in the same city is priced by road distance, with a rule
 * worked out from that city's prices. Keep in step with src/lib/accra-zones.ts.
 */
import { HOME_CITY, matchCity } from './delivery-cities';

export const ACCRA_PICKUP = 'Kaneshie';

/** Each city's pickup point: prices are from here, and businesses bring parcels here. */
export const CITY_PICKUP: Record<string, string> = { Accra: ACCRA_PICKUP, 'Sekondi-Takoradi': 'Anaji' };
export const ZONE_CITIES = Object.keys(CITY_PICKUP);

export type AccraZone = {
  id: string;
  city: string;
  name: string;
  group: string;
  places: string[];
  /** Shown beside the zone, e.g. "Quote separately". */
  note?: string;
};

export const ACCRA_ZONES: AccraZone[] = [
  {
    id: 'central',
    city: 'Accra',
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
    city: 'Accra',
    name: 'North',
    group: 'Outer',
    places: ['Madina', 'Legon', 'Haatso', 'Achimota', 'Adenta', 'Dome', 'Kwabenya', 'Oyarifa', 'Ashaley Botwe'],
  },
  { id: 'east', city: 'Accra', name: 'East', group: 'Outer', places: ['Spintex', 'Baatsona', 'Teshie', 'Nungua', 'Sakumono'] },
  { id: 'tema', city: 'Accra', name: 'Tema', group: 'Outer', places: ['Tema', 'Tema Communities 1–25', 'Ashaiman'] },
  {
    id: 'west',
    city: 'Accra',
    name: 'West',
    group: 'Outer',
    places: ['Dansoman', 'Darkuman', 'Gbawe', 'Kasoa', 'Weija', 'Bortianor', 'Amasaman', 'Pokuase'],
  },

  {
    id: 'tk-central',
    city: 'Sekondi-Takoradi',
    name: 'Central Takoradi',
    group: 'Central',
    places: ['Market Circle', 'European Town', 'New Takoradi', 'Beach Road'],
  },
  {
    id: 'tk-sekondi',
    city: 'Sekondi-Takoradi',
    name: 'Sekondi',
    group: 'Sekondi',
    places: ['Sekondi', 'Kojokrom'],
  },
  {
    id: 'tk-outer',
    city: 'Sekondi-Takoradi',
    name: 'Outer Takoradi',
    group: 'Outer',
    places: [
      'Anaji',
      'Fijai',
      'Effia',
      'Effiakuma',
      'Kwesimintsim',
      'Apremdo',
      'Airport Ridge',
      'East Tanokrom',
      'West Tanokrom',
      'Ntankoful',
      'Apollo',
    ],
  },
  {
    id: 'tk-towns',
    city: 'Sekondi-Takoradi',
    name: 'Nearby towns',
    group: 'Inter-town',
    places: ['Tarkwa', 'Axim', 'Prestea', 'Elubo', 'Half Assini'],
  },
];

export const ACCRA_PLACES = ACCRA_ZONES.flatMap((z) => z.places);
const CITY_OF_PLACE = new Map(ACCRA_ZONES.flatMap((z) => z.places.map((p) => [p, z.city] as const)));
/** The city a zone place belongs to. */
export const zoneCityOf = (place: string) => CITY_OF_PLACE.get(place);
/** Far towns (Tarkwa, Axim…): never priced from the city's own prices. */
const TOWNS = new Set(ACCRA_ZONES.filter((z) => z.group === 'Inter-town').flatMap((z) => z.places));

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
  // Sekondi-Takoradi
  'Market Circle': [4.897, -1.76],
  'European Town': [4.892, -1.752],
  'New Takoradi': [4.886, -1.738],
  'Beach Road': [4.888, -1.748],
  Sekondi: [4.934, -1.709],
  Kojokrom: [4.952, -1.728],
  Anaji: [4.918, -1.79],
  Fijai: [4.935, -1.73],
  Effia: [4.92, -1.755],
  Effiakuma: [4.925, -1.77],
  Kwesimintsim: [4.911, -1.778],
  Apremdo: [4.933, -1.805],
  'Airport Ridge': [4.895, -1.775],
  'East Tanokrom': [4.905, -1.76],
  'West Tanokrom': [4.907, -1.77],
  Ntankoful: [4.906, -1.806],
  Apollo: [4.899, -1.768],
  Tarkwa: [5.3, -1.996],
  Axim: [4.866, -2.24],
  Prestea: [5.433, -2.143],
  Elubo: [5.283, -2.766],
  'Half Assini': [5.05, -2.88],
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
/** Sekondi-Takoradi areas customers can choose that are not zone places: they cost the same as the one beside them. */
const PRICED_LIKE: Record<string, string> = {
  takoradiharbour: 'New Takoradi',
  tanokrom: 'West Tanokrom',
  mpintsin: 'Effiakuma',
  ketan: 'Sekondi',
  essikado: 'Sekondi',
};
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
  if (Object.hasOwn(PRICED_LIKE, key)) return PRICED_LIKE[key];
  if (key === 'ashalebotwe') return 'Ashaley Botwe';
  if (key === 'korlebuteachinghospital') return 'Korle-Bu';
  // "New Market, Kasoa": the town's own price.
  return /, *(Tema|Kasoa)$/.exec(text.trim())?.[1];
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

/** The published Accra prices for the website, or null when there are none. */
export function publicAccraZones(state: AccraZonesState) {
  const inAccra = <T>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([place]) => zoneCityOf(place) === 'Accra'));
  const prices = inAccra(state.live);
  if (!Object.keys(prices).length) return null;
  return {
    pickup: ACCRA_PICKUP,
    groups: ACCRA_ZONES.filter((z) => z.city === 'Accra').map((z) => ({ name: z.name, places: z.places })),
    prices,
    coords: inAccra(ACCRA_COORDS),
    busy: state.busyLive,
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

/** A city's distance rule, from the prices set for its pickup point; null with no prices. */
export function distanceRule(prices: ZonePrices, city = 'Accra'): DistanceRule | null {
  const pickup = CITY_PICKUP[city];
  if (!pickup) return null;
  const rows = Object.entries(prices)
    .filter(([place]) => zoneCityOf(place) === city)
    .map(([place, r]) => [roadKmBetween(pickup, place), r] as const)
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

/**
 * The zone city a typed place is in: a zone place's city, else Accra for
 * "…, Accra", else our home city for a place with no city. Null for other cities.
 */
export function zoneCityOfText(text: string): string | null {
  const place = zonePlaceOf(text);
  if (place) return zoneCityOf(place) ?? null;
  const city = matchCity(text);
  if (city === 'Accra') return 'Accra';
  return city ? null : HOME_CITY;
}

function basePriceFor(live: ZonePrices, fromPlace: string, toPlace: string): Range | null {
  const drop = zonePlaceOf(toPlace);
  if (!drop) return null;
  const city = zoneCityOf(drop);
  if (!city || zoneCityOfText(fromPlace) !== city) return null;
  const pickup = zonePlaceOf(fromPlace);
  // Pickup at the city's pickup point, or a place in the city we don't know: the drop-off's price.
  if (!pickup || pickup === CITY_PICKUP[city]) return live[drop] ?? null;
  // A far town with no price of its own has no zone price: a flat city price must not cover 100 km.
  if ([pickup, drop].some((p) => TOWNS.has(p) && !live[p])) return null;
  const rule = distanceRule(live, city);
  const km = roadKmBetween(pickup, drop);
  return rule && km != null ? rangeForKm(rule, km) : null;
}
