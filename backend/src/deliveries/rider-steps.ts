import type { RiderDocKind } from './rider-account.schema';
import { RIDER_STEPS, type RiderStep } from './delivery-rider.schema';

/** The rider terms riders must accept. Keep in step with src/lib/rider-terms.ts. */
export const RIDER_TERMS_VERSION = '2026-12-18';

/** 0XXXXXXXXX, whatever way the number was typed. */
export const phoneKey = (p: string) => {
  const d = p.replace(/\D/g, '');
  if (d.startsWith('233')) return `0${d.slice(3)}`;
  if (d.length === 9) return `0${d}`;
  return d;
};

export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** What each application step needs: typed answers and photos. */
export const STEP_SPEC: Record<RiderStep, { fields: string[]; optional?: string[]; docs: RiderDocKind[] }> = {
  details: { fields: [], optional: ['dateOfBirth', 'area'], docs: [] },
  'ghana-card': { fields: ['ghanaCard'], docs: ['ghana-card-front', 'ghana-card-back'] },
  licence: { fields: ['licenceNumber', 'licenceExpiry'], docs: ['licence'] },
  bike: { fields: ['bikePlate', 'insuranceExpiry', 'roadworthyExpiry'], optional: ['bikeModel'], docs: ['bike-registration', 'insurance', 'roadworthy'] },
  ppe: { fields: [], docs: ['ppe'] },
  momo: { fields: ['momoNetwork', 'momoNumber'], docs: [] },
  guarantor: { fields: ['guarantorName', 'guarantorPhone', 'guarantorRelation'], docs: ['guarantor-card', 'guarantor-form'] },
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


/** Steps a rider has fully done, from what is saved: typed answers and photos. */
export function completedSteps(rider: Record<string, unknown>, docKinds: Iterable<string>): RiderStep[] {
  const have = new Set(docKinds);
  return RIDER_STEPS.filter((step) => {
    if (step === 'details') return true;
    const spec = STEP_SPEC[step];
    return spec.fields.every((f) => String(rider[f] ?? '').trim()) && spec.docs.every((k) => have.has(k));
  });
}
