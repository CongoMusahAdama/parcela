/**
 * Public contact details for the marketing site. Orders arrive on WhatsApp for
 * now ("WhatsApp the order" in the delivery brief); swap for Parcela's own
 * number when it is set.
 */
export const WHATSAPP_NUMBER = "233509154727";
export const WHATSAPP_DISPLAY = "050 915 4727";

/** Rider sign-up (the rider app; also at rider.useparcela.com). */
export const RIDER_SIGNUP_PATH = "/ride";

/** Booking form page; it sends the finished order to WhatsApp. */
export const BOOKING_PATH = "/book";

export function whatsappLink(text: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

/** Off-site links (WhatsApp) open in a new tab; on-site pages open in place. */
export function linkTargetProps(href: string) {
  return /^https?:\/\//.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}
