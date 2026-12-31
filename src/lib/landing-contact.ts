/**
 * Parcela's one public number, for calls and WhatsApp: website, letters, rider
 * app and SMS. The API has it too, in its SMS texts (0536353665).
 */
export const WHATSAPP_NUMBER = "233536353665";
export const WHATSAPP_DISPLAY = "053 635 3665";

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
