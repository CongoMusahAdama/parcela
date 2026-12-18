/**
 * Parcela rider terms. Change RIDER_TERMS_VERSION whenever the text changes:
 * every rider is then asked to accept the new version before their next order.
 * Keep it in step with RIDER_TERMS_VERSION in backend/src/deliveries/rider-steps.ts.
 */
export const RIDER_TERMS_VERSION = "2026-12-18";
export const RIDER_TERMS_DATE = "18 December 2026";

export type TermsSection = { title: string; points: string[] };

export const RIDER_TERMS: TermsSection[] = [
  {
    title: "1. About these terms",
    points: [
      "These terms are between you and Parcela, a delivery service in Ghana. They apply every time you use the Parcela Rider app or deliver for Parcela.",
      "You deliver as an independent rider. You choose when you go online, and you are not a Parcela employee.",
    ],
  },
  {
    title: "2. Joining and staying active",
    points: [
      "Everything you give us must be true and your own: your Ghana Card, riding licence (Class A), motorbike papers, MoMo number and guarantor.",
      "You must have at least 1 year of riding experience and a motorbike you are allowed to use.",
      "You must upload a police clearance report within 30 days of approval. If you don't, your account is paused until you do.",
      "Keep your licence, insurance and roadworthy certificate up to date. We remind you before they expire. An expired document pauses your account.",
      "Before each shift the app checks your face, so only you can deliver with your account. Never let anyone else use it.",
    ],
  },
  {
    title: "3. What you earn",
    points: [
      "For every completed delivery you get 90% of the delivery fee in your Parcela wallet. Parcela keeps 10%.",
      "If Parcela changes its share, we tell you in the app at least 14 days before. The change only applies to new deliveries.",
      "You can withdraw to your MoMo number at any time. The smallest withdrawal is GHS 10, and withdrawals are free.",
      "Money is only sent to the MoMo number registered in your own name. Changing it needs Parcela's approval.",
      "You can't withdraw while you owe Parcela cash.",
    ],
  },
  {
    title: "4. Cash from customers",
    points: [
      "Cash you collect belongs to Parcela. Record it in the app before you hand over the parcel, and only collect the amount the app shows.",
      "Hand the cash in the same day, and within 24 hours at the latest, by MoMo or at the Parcela office.",
      "You may hold up to GHS 500 of Parcela's cash. At that limit you get no cash orders until you hand in.",
      "If you don't hand in on time, you get no new orders, and Parcela may contact your guarantor. Your guarantor agrees to pay any cash you don't hand in.",
    ],
  },
  {
    title: "5. Doing deliveries",
    points: [
      "Only collect a parcel when the shop confirms the pickup code, and only hand it over after the customer gives you their delivery code.",
      "Keep parcels closed, clean, dry and safe. Never open a customer's parcel.",
      "Go straight from pickup to the customer. Don't carry passengers or other goods while delivering.",
      "If you can't deliver, follow the steps in the app and call Parcela. Parcela decides what happens to the fee for failed or returned deliveries and shows it in the app.",
    ],
  },
  {
    title: "6. Safety and conduct",
    points: [
      "Always wear your helmet and reflective vest, and obey Ghana's road traffic laws.",
      "Never ride after drinking alcohol or taking drugs.",
      "Be polite to shops and customers. Never ask a customer for extra money.",
      "Customers' names, phone numbers and addresses are only for the delivery. Don't keep, share or use them for anything else.",
    ],
  },
  {
    title: "7. Lost or damaged parcels",
    points: [
      "Report any accident, loss or damage to Parcela straight away.",
      "If a parcel is lost or damaged because you didn't follow these terms, Parcela looks into it with you and may take the cost from your wallet.",
    ],
  },
  {
    title: "8. Your account",
    points: [
      "Parcela may pause or suspend your account if you break these terms, a document expires, you owe cash, or customers report serious problems. We tell you why.",
      "You can stop riding for Parcela at any time. Hand in any cash you owe first, and we pay out the rest of your wallet.",
    ],
  },
  {
    title: "9. Your information",
    points: [
      "We use your documents and face photo only to confirm who you are and to keep riders and customers safe. They are stored encrypted, and only the Parcela team can see them.",
      "While you're online, the app uses your location to give you orders and show customers where their parcel is.",
      "We share your details only with the services we need to run Parcela, such as our SMS and payment providers, or when the law requires it.",
    ],
  },
  {
    title: "10. Changes and contact",
    points: [
      "If we change these terms, we show you the new version in the app, and you accept it before your next order.",
      "These terms follow the laws of Ghana.",
      "Questions? Call or WhatsApp Parcela on 050 915 4727.",
    ],
  },
];
