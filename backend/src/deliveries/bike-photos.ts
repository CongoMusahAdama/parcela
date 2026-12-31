import type { RiderDocKind } from './rider-account.schema';

/** The 4 photos of the motorbike itself. Keep in step with src/lib/bike-photos.ts. */
export const BIKE_PHOTOS = ['bike-front', 'bike-back', 'bike-left', 'bike-right'] as const satisfies readonly RiderDocKind[];

export const missingBikePhotos = (kinds: Iterable<string>) => {
  const have = new Set(kinds);
  return BIKE_PHOTOS.filter((k) => !have.has(k));
};

/** How long riders who joined before get to add them. */
export const BIKE_PHOTO_WORKING_DAYS = 3;

/** Ghana's public holidays with a fixed date (month-day). */
const HOLIDAYS = new Set(['01-01', '01-07', '03-06', '05-01', '07-01', '09-21', '12-25', '12-26']);

/** The end of the nth working day after `from` (Ghana time is UTC). */
export function workingDaysAfter(from: Date, days: number): Date {
  const d = new Date(from);
  for (let left = days; left > 0; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    if (!weekend && !HOLIDAYS.has(d.toISOString().slice(5, 10))) left -= 1;
  }
  d.setUTCHours(23, 59, 59, 0);
  return d;
}
