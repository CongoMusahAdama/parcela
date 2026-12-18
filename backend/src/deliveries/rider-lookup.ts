import type { Model } from 'mongoose';
import { phoneKey } from './rider-steps';

type WithPhone = { riderId: string; phone: string; phoneKey?: string };

/** Older riders were saved before phoneKey existed; each server fills theirs in once. */
let backfilled = false;

/**
 * Finds a rider by phone number using the indexed phoneKey field, so we don't
 * load every rider. The first lookup on a fresh server also fills in phoneKey
 * for riders saved before it existed.
 */
export async function findRiderByPhone<T extends WithPhone>(riders: Model<any>, phone: string): Promise<T | null> {
  const key = phoneKey(phone);
  if (!key) return null;
  const hit = await riders.findOne({ phoneKey: key }).lean<T | null>();
  if (hit || backfilled) return hit;
  const all = await riders.find().lean<T[]>();
  let found: T | null = null;
  for (const r of all) {
    const k = phoneKey(r.phone);
    if (r.phoneKey !== k) await riders.updateOne({ riderId: r.riderId }, { $set: { phoneKey: k } });
    if (k === key) found = r;
  }
  backfilled = true;
  return found;
}
