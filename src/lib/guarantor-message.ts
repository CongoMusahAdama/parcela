import { whatsappLink } from "@/lib/landing-contact";

/** What a rider's guarantor sends Parcela on WhatsApp instead of signing; they add their own name. */
export const guarantorMessage = (riderName: string) =>
  `I AGREE to be the guarantor for ${riderName || "(rider's full name)"}. I know this rider, and I will pay any money they collect for Parcela and do not hand in. My full name:`;

/**
 * Opens the rider's WhatsApp to their guarantor, with a link that puts the agreement in the
 * guarantor's own WhatsApp to Parcela. Without a good number the rider picks the contact.
 */
export function askGuarantorLink(riderName: string, guarantorName: string, guarantorPhone: string) {
  const local = guarantorPhone.replace(/\D/g, "").replace(/^(00)?233/, "").replace(/^0/, "");
  const to = /^\d{9}$/.test(local) ? `233${local}` : "";
  const text =
    `Hello${guarantorName.trim() ? ` ${guarantorName.trim()}` : ""}, I am joining Parcela as a delivery rider. Please be my guarantor.\n\n` +
    `If you agree, tap this link, add your full name at the end and press send:\n${whatsappLink(`${guarantorMessage(riderName)} `)}\n\n` +
    `Then send me a screenshot of the message. Thank you. ${riderName}`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
