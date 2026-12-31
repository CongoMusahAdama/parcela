/**
 * Empty labels and seals, ready to print on A4. Made from the ShippingLabel and
 * SealSticker designs in DeliveryLabel.tsx: make the files again if those change.
 */
export const RIDER_LABELS_PDF = "/labels/parcela-empty-labels.pdf";
export const BUSINESS_LABELS_PDF = "/labels/parcela-labels-and-seals.pdf";

/** What a business gets on WhatsApp, with the link to its labels and seals. */
export const labelsMessage = (name: string, origin: string) =>
  `Hello ${name}, here are your Parcela labels and seals: ${origin}${BUSINESS_LABELS_PDF}\n\n` +
  "1. Print them on sticker paper, or on plain paper with clear tape.\n" +
  "2. Pack the order, then write the tracking number, customer name, phone and area on a label and stick it on the parcel.\n" +
  "3. Put a seal across the opening.\n\n" +
  "You can use the link again any time you need more.";
