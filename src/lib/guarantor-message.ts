/** What a rider's guarantor sends Parcela on WhatsApp instead of signing; they add their own name. */
export const guarantorMessage = (riderName: string) =>
  `I AGREE to be the guarantor for ${riderName || "(rider's full name)"}. I know this rider, and I will pay any cash they collect for Parcela and do not hand in. My full name:`;
