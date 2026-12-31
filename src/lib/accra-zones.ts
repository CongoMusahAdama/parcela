/**
 * Accra zone price maths for the website and the admin page: road distances and the rule that
 * prices another pickup by distance. Keep in step with
 * backend/src/deliveries/accra-zones.ts (the server uses that one for orders).
 */
export type Range = [number, number];
export type Coords = Record<string, [number, number]>;

/** Road km between two places (straight line × 1.3), to the nearest half km. */
export function roadKmBetween(
  coords: Coords,
  a: string,
  b: string,
): number | null {
  const p = coords[a];
  const q = coords[b];
  if (!p || !q) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(q[0] - p[0]) / 2) ** 2 +
    Math.cos(rad(p[0])) *
      Math.cos(rad(q[0])) *
      Math.sin(rad(q[1] - p[1]) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.round(km * 2) / 2;
}

export type DistanceRule = {
  low: { base: number; perKm: number };
  high: { base: number; perKm: number };
  min: number;
};

function fit(points: [number, number][]) {
  const n = points.length;
  const mx = points.reduce((t, [x]) => t + x, 0) / n;
  const my = points.reduce((t, [, y]) => t + y, 0) / n;
  const sxx = points.reduce((t, [x]) => t + (x - mx) ** 2, 0);
  if (n < 2 || sxx < 1) {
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
  return {
    base: Math.round(base * 100) / 100,
    perKm: Math.round(perKm * 100) / 100,
  };
}

/** price ≈ base + perKm × km, worked out from the prices set for pickups in `pickup`. */
export function distanceRule(
  coords: Coords,
  pickup: string,
  prices: Record<string, Range>,
): DistanceRule | null {
  const rows = Object.entries(prices)
    .map(([place, r]) => [roadKmBetween(coords, pickup, place), r] as const)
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

export const rangeText = (r: Range | null | undefined, cur = "GH₵") =>
  !r ? "" : r[0] === r[1] ? `${cur} ${r[0]}` : `${cur} ${r[0]} – ${r[1]}`;

/** "Mon–Fri 07:00–09:00 and 16:00–19:00" */
export function busyText(b: {
  weekdaysOnly: boolean;
  windows: { from: string; to: string }[];
}) {
  const times = b.windows.map((w) => `${w.from}–${w.to}`);
  const list =
    times.length > 1
      ? `${times.slice(0, -1).join(", ")} and ${times[times.length - 1]}`
      : (times[0] ?? "");
  return `${b.weekdaysOnly ? "Mon–Fri" : "Every day"} ${list}`;
}

export type BusyWindow = { on: boolean; weekdaysOnly: boolean; windows: { from: string; to: string }[]; extra: Range };

/** The published Accra prices, sent with the public price list. */
export type PublicZones = {
  pickup: string;
  groups: { name: string; places: string[] }[];
  prices: Record<string, Range>;
  coords: Coords;
  busy: BusyWindow;
};

/** Accra places customers choose from. Tema and Kasoa are listed as cities. Same names as the server. */
export const ACCRA_AREAS = [
  "Osu", "Labone", "Cantonments", "Airport Residential", "Dzorwulu", "Adabraka", "East Legon", "Okponglo", "American House",
  "Adjiringanor", "Kanda Estate", "Kokomlemle", "Kaneshie", "Korle Gonno", "Korle-Bu", "Madina", "Legon", "Haatso", "Achimota",
  "Adenta", "Dome", "Kwabenya", "Oyarifa", "Ashaley Botwe", "Spintex", "Baatsona", "Teshie", "Nungua", "Sakumono",
  "Tema Communities 1–25", "Ashaiman", "Dansoman", "Darkuman", "Gbawe", "Weija", "Bortianor", "Amasaman", "Pokuase",
].sort((a, b) => a.localeCompare(b));

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** "Spintex, Accra" -> "Spintex"; "Community 5, Tema" -> "Tema Communities 1–25". */
function zonePlaceOf(z: PublicZones, text: string): string | undefined {
  const first = text.split(",")[0]?.trim() ?? "";
  if (/^(tema\s*)?comm(unity|unities)?\.?\s*\d+/i.test(first)) return "Tema Communities 1–25";
  const key = squash(first);
  const known = key ? Object.keys(z.coords).find((p) => squash(p) === key) : undefined;
  // "New Market, Kasoa": the town's own price.
  return known ?? /, *(Tema|Kasoa)$/.exec(text.trim())?.[1];
}

/** Ghana is on GMT all year, so UTC time is Ghana time. */
export function isBusyNow(b: BusyWindow, now = new Date()) {
  if (!b.on || (b.weekdaysOnly && [0, 6].includes(now.getUTCDay()))) return false;
  const hhmm = now.toISOString().slice(11, 16);
  return b.windows.some((w) => hhmm >= w.from && hhmm < w.to);
}

/** The price an order in Accra gets right now, worked out as the server does it. Null when no zone price fits. */
export function zonePrice(z: PublicZones, from: string, to: string, now = new Date()): { range: Range; km: number | null; busy: boolean } | null {
  const drop = zonePlaceOf(z, to);
  const pickup = zonePlaceOf(z, from);
  if (!drop || !(pickup || /(^|[\s,])accra$/i.test(from.trim()))) return null;
  const km = roadKmBetween(z.coords, pickup ?? z.pickup, drop);
  let range: Range | null | undefined;
  if (!pickup || pickup === z.pickup) range = z.prices[drop];
  else {
    const rule = distanceRule(z.coords, z.pickup, z.prices);
    range = rule && km != null ? rangeForKm(rule, km) : null;
  }
  if (!range) return null;
  const busy = isBusyNow(z.busy, now);
  return { range: busy ? [range[0] + z.busy.extra[0], range[1] + z.busy.extra[1]] : range, km: pickup ? km : null, busy };
}
