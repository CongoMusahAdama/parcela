import type { RiderDocKind } from './rider-account.schema';
import { BIKE_PHOTOS } from './bike-photos';
import { RIDER_STEPS, type RiderStep } from './delivery-rider.schema';

/** The rider terms riders must accept. Keep in step with src/lib/rider-terms.ts. */
export const RIDER_TERMS_VERSION = '2026-12-31';

/** 0XXXXXXXXX, whatever way the number was typed. */
export const phoneKey = (p: string) => {
  const d = p.replace(/\D/g, '');
  // 0531234567, 531234567, 233531234567, +233 0531234567 and 00233531234567 are all one number.
  const local = /^(?:00)?(?:233)?0?(\d{9})$/.exec(d)?.[1];
  return local ? `0${local}` : d;
};

/** A full Ghana number, once written as 0XXXXXXXXX. */
export const isGhanaPhone = (p: string) => /^0\d{9}$/.test(phoneKey(p));

export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What each application step needs: typed answers and photos. */
export const STEP_SPEC: Record<RiderStep, { fields: string[]; optional?: string[]; docs: RiderDocKind[] }> = {
  details: { fields: [], optional: ['dateOfBirth', 'area'], docs: [] },
  'ghana-card': { fields: ['ghanaCard'], docs: ['ghana-card-front', 'ghana-card-back'] },
  licence: { fields: ['licenceNumber', 'licenceExpiry'], docs: ['licence'] },
  bike: { fields: ['bikePlate', 'insuranceExpiry', 'roadworthyExpiry'], optional: ['bikeModel'], docs: ['bike-registration', 'insurance', 'roadworthy', ...BIKE_PHOTOS] },
  momo: { fields: ['momoNetwork', 'momoNumber'], docs: [] },
  guarantor: { fields: ['guarantorName', 'guarantorPhone', 'guarantorRelation'], docs: ['guarantor-form'] },
  face: { fields: [], docs: ['selfie'] },
};

export const FIELD_RULES: Record<string, (v: string) => string | null> = {
  ghanaCard: (v) => (/^GHA-?\d{9}-?\d$/i.test(v.replace(/\s/g, '')) ? null : 'Enter the Ghana Card number, like GHA-123456789-0.'),
  licenceExpiry: (v) => (DATE.test(v) ? null : 'Choose the licence expiry date.'),
  insuranceExpiry: (v) => (DATE.test(v) ? null : 'Choose the insurance expiry date.'),
  roadworthyExpiry: (v) => (DATE.test(v) ? null : 'Choose the roadworthy expiry date.'),
  dateOfBirth: (v) => (DATE.test(v) ? null : 'Choose your date of birth.'),
  momoNetwork: (v) => (['MTN', 'Telecel', 'AT'].includes(v) ? null : 'Choose your MoMo network.'),
  momoNumber: (v) => (phoneKey(v).length === 10 ? null : 'Enter a valid MoMo number.'),
  guarantorPhone: (v) => (phoneKey(v).length === 10 ? null : "Enter your guarantor's phone number."),
};

/** What to call each box and photo when it is missing. */
const DATE_HINT = '(type it like 15/03/2027)';
export const MISSING_LABEL: Record<string, string> = {
  ghanaCard: 'Ghana Card number',
  licenceNumber: 'licence number',
  licenceExpiry: `licence expiry date ${DATE_HINT}`,
  bikePlate: 'number plate',
  insuranceExpiry: `insurance expiry date ${DATE_HINT}`,
  roadworthyExpiry: `roadworthy expiry date ${DATE_HINT}`,
  momoNetwork: 'MoMo network',
  momoNumber: 'MoMo number',
  guarantorName: "guarantor's name",
  guarantorPhone: "guarantor's phone number",
  guarantorRelation: 'how you know your guarantor',
  'ghana-card-front': 'photo of the front of your Ghana Card',
  'ghana-card-back': 'photo of the back of your Ghana Card',
  licence: 'photo of your licence',
  'bike-registration': 'photo of the registration document',
  insurance: 'photo of the insurance certificate',
  roadworthy: 'photo of the roadworthy certificate',
  'bike-front': 'photo of the front of your motorbike',
  'bike-back': 'photo of the back of your motorbike',
  'bike-left': 'photo of the left side of your motorbike',
  'bike-right': 'photo of the right side of your motorbike',
  'guarantor-form': 'screenshot of your guarantor’s I AGREE message',
  selfie: 'face photo',
};

/** "Still needed: number plate, insurance expiry date (…)." */
export const stillNeeded = (keys: string[]) => `Still needed: ${keys.map((k) => MISSING_LABEL[k] ?? k).join(', ')}.`;

/** Steps a rider has fully done, from what is saved: typed answers and photos. */
export function completedSteps(rider: Record<string, unknown>, docKinds: Iterable<string>): RiderStep[] {
  const have = new Set(docKinds);
  return RIDER_STEPS.filter((step) => {
    if (step === 'details') return true;
    const spec = STEP_SPEC[step];
    return spec.fields.every((f) => String(rider[f] ?? '').trim()) && spec.docs.every((k) => have.has(k));
  });
}
