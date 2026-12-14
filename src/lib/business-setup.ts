import type { BusinessStatus, SetupType } from "@/lib/platform-api";
import { WAYS_IN, type WayIn } from "@/lib/ways-in";

export type SetupTask = { id: string; label: string; who: "Parcela" | "Business" };

/** Tasks every business goes through, whatever the setup type. */
const COMMON_START: SetupTask[] = [
  { id: "pickup", label: "Confirm the pickup location and opening hours", who: "Parcela" },
  { id: "payment", label: "Explain payment: customers pay Parcela (MoMo), never the rider", who: "Parcela" },
];

const COMMON_END: SetupTask[] = [
  { id: "test-order", label: "Run a test order from start to tracking", who: "Parcela" },
  { id: "go-live", label: "Tell the business they're live", who: "Parcela" },
];

/**
 * What the team does to onboard each type of business. Mirrors the
 * /works-with pages so sales and setup tell the same story.
 */
const TYPE_TASKS: Record<SetupType, SetupTask[]> = {
  "your-website": [
    { id: "site-checkout", label: "BigM adds Parcela delivery to the website checkout", who: "Parcela" },
    { id: "site-key", label: "Put the business's order key on the website's server", who: "Parcela" },
    { id: "site-price", label: "Delivery price shows at checkout", who: "Parcela" },
    { id: "site-orders", label: "Send a test order: it shows up in Deliveries", who: "Parcela" },
  ],
  "shopify-woocommerce": [
    { id: "store-link", label: "Create the store's private Parcela link", who: "Parcela" },
    { id: "store-send", label: "Send the link to the business", who: "Parcela" },
    { id: "store-paste", label: "Business pastes the link in their store settings", who: "Business" },
    { id: "store-shipping", label: "Parcela added as a delivery option at checkout", who: "Business" },
  ],
  instagram: [
    { id: "ig-link", label: "Send them their “Deliver with Parcela” link", who: "Parcela" },
    { id: "ig-bio", label: "Business adds the link to their bio and chats", who: "Business" },
  ],
  whatsapp: [
    { id: "wa-save", label: "Save the business's number in the Parcela WhatsApp", who: "Parcela" },
    { id: "wa-format", label: "Show them what to send for each order", who: "Parcela" },
    { id: "wa-book", label: "Show them the booking page (useparcela.com/book)", who: "Parcela" },
  ],
  "sms-alerts": [
    { id: "sms-number", label: "Give them the Parcela number for order alerts", who: "Parcela" },
    { id: "sms-on", label: "Business turns on SMS alerts to our number", who: "Business" },
    { id: "sms-test", label: "First alert received by the team", who: "Parcela" },
  ],
};

export function setupTasks(type: SetupType): SetupTask[] {
  return [...COMMON_START, ...TYPE_TASKS[type], ...COMMON_END];
}

export function setupProgress(type: SetupType, done: string[]) {
  const tasks = setupTasks(type);
  const count = tasks.filter((t) => done.includes(t.id)).length;
  return { done: count, total: tasks.length, percent: Math.round((count / tasks.length) * 100) };
}

export function wayFor(type: SetupType): WayIn {
  return WAYS_IN.find((w) => w.slug === type) ?? WAYS_IN[0]!;
}

/** Short label for chips and table cells. */
export const SETUP_LABEL: Record<SetupType, string> = {
  "your-website": "Website (BigM)",
  "shopify-woocommerce": "Shopify / WooCommerce",
  instagram: "Instagram link",
  whatsapp: "WhatsApp",
  "sms-alerts": "SMS alerts",
};

export const SETUP_TONE: Record<SetupType, string> = {
  "your-website": "bg-sky-50 text-sky-800 ring-sky-200",
  "shopify-woocommerce": "bg-lime-50 text-lime-800 ring-lime-200",
  instagram: "bg-pink-50 text-pink-800 ring-pink-200",
  whatsapp: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "sms-alerts": "bg-amber-50 text-amber-900 ring-amber-200",
};

export const BUSINESS_STATUS_META: Record<BusinessStatus, { label: string; tone: string }> = {
  lead: { label: "Lead", tone: "bg-stone-100 text-stone-700" },
  setting_up: { label: "Setting up", tone: "bg-amber-100 text-amber-900" },
  live: { label: "Live", tone: "bg-emerald-100 text-emerald-800" },
  paused: { label: "Paused", tone: "bg-rose-100 text-rose-800" },
};

/** Digits only, Ghana numbers as 0XXXXXXXXX, so orders can be matched to businesses. */
export function phoneKey(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233")) return `0${digits.slice(3)}`;
  return digits.length === 9 ? `0${digits}` : digits;
}
