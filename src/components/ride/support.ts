import { WHATSAPP_DISPLAY as DISPLAY, WHATSAPP_NUMBER as NUMBER } from "@/lib/landing-contact";

/** Where riders get help: Parcela's one support line, for WhatsApp and calls. */
export const RIDER_SUPPORT = [{ name: "Parcela support", display: DISPLAY, intl: NUMBER }] as const;

export const WHATSAPP_NUMBER = RIDER_SUPPORT[0].intl;
export const WHATSAPP_DISPLAY = RIDER_SUPPORT[0].display;

export function whatsappLink(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
