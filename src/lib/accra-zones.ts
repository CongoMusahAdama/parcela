/**
 * Accra zone price maths for the admin page: road distances and the rule that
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
