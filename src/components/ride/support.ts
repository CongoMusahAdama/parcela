/**
 * Who riders reach when they need help: the two Parcela admins.
 * WhatsApp goes to the first; riders can call either.
 */
export const RIDER_SUPPORT = [
  { name: "Parcela support", display: "050 662 6068", intl: "233506626068" },
  { name: "Parcela support (2)", display: "053 635 3665", intl: "233536353665" },
] as const;

export const WHATSAPP_NUMBER = RIDER_SUPPORT[0].intl;
export const SECOND_NUMBER = RIDER_SUPPORT[1].intl;
export const WHATSAPP_DISPLAY = `${RIDER_SUPPORT[0].display} or ${RIDER_SUPPORT[1].display}`;

export function whatsappLink(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
