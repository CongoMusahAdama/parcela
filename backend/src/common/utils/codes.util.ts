import { randomInt } from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomText = (length: number, alphabet = ALPHABET) =>
  Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('');

export function generateBookingReference(): string {
  return `PCL-${randomText(4)}-${randomText(4)}`;
}

/** Release code for a parcel: random, not derived from the reference anyone can see. */
export function generatePickupCode(): string {
  return `PKP-${randomText(6)}`;
}

/** Secret part of a tracking link: random, not derived from the reference. */
export function generateTrackingToken(): string {
  return randomText(12, 'abcdefghjkmnpqrstuvwxyz23456789');
}

export function derivePickupCodeFromReference(bookingReference: string): string {
  const compact = bookingReference.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const segment = compact.slice(-4).padStart(4, '0');
  return `PKP-${segment}`;
}

export function deriveTrackingToken(bookingReference: string): string {
  const clean = bookingReference.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.slice(-10).toLowerCase();
}

export function generateBookingItemId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}
