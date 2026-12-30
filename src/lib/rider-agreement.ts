import { buildLetter, letterDate, printable, SIGNATORY } from "@/lib/business-contract";
import type { DeliveryRiderRow } from "@/lib/platform-api";
import type { RiderMe } from "@/lib/rider-api";
import { RIDER_TERMS, RIDER_TERMS_DATE, RIDER_TERMS_VERSION } from "@/lib/rider-terms";

/** What the printed agreement needs to know about a rider. */
export type AgreementRider = Pick<DeliveryRiderRow, "name" | "code" | "phone"> & Partial<DeliveryRiderRow | RiderMe>;

/** Empty: the row's own rule is the line to write on. */
const BLANK = " ";

const day = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : letterDate(d);
};

/**
 * The rider terms as an agreement to print and sign: the same words the rider
 * accepts in the app. With no rider it is a blank form to fill in by hand.
 */
export function buildRiderAgreement(person?: AgreementRider, date = new Date()): Promise<File> {
  const rider = person as (Pick<DeliveryRiderRow, "name" | "code" | "phone"> & Partial<DeliveryRiderRow>) | undefined;
  // Only when they accepted these very words, not an older version.
  const accepted = rider?.termsVersion === RIDER_TERMS_VERSION ? day(rider.termsAcceptedAt) : "";
  const name = rider ? printable(rider.name) : "";
  const row = (label: string, ...parts: (string | null | undefined)[]): [string, string[]] => [
    label,
    [parts.filter(Boolean).join(" · ") || BLANK],
  ];
  const expires = (v?: string | null) => (v ? `expires ${day(v)}` : "");
  return buildLetter({
    title: "Rider Agreement",
    strap: ["Safety, Conduct", "and Delivery Terms"],
    date: rider ? letterDate(date) : "Date: ________________",
    intro: `This agreement is between **Parcela** and ${name ? `**${name}**` : "the rider named below"} (the Rider). It uses the same terms as the Parcela Rider app, version of ${RIDER_TERMS_DATE}. “You” means the Rider.`,
    sections: [
      {
        title: "Rider Details",
        blocks: [
          {
            rows: [
              row("Full name", name),
              row("Rider number", rider?.code),
              row("Phone", rider?.phone),
              row("Ghana Card", rider?.ghanaCard),
              row("Riding licence", rider?.licenceNumber, expires(rider?.licenceExpiry)),
              row("Motorbike", rider?.bikePlate, rider?.bikeModel),
              row("Motor insurance", expires(rider?.insuranceExpiry)),
              row("Roadworthy certificate", expires(rider?.roadworthyExpiry)),
              row("MoMo number for payments", rider?.momoNetwork, rider?.momoNumber),
              // Riders who joined in the app gave a guarantor, not an emergency contact.
              ...(!rider || rider.emergencyName ? [row("Emergency contact", rider?.emergencyName, rider?.emergencyPhone)] : []),
              row("Guarantor", rider?.guarantorName, rider?.guarantorPhone),
              ...(accepted ? [row("Terms accepted in the app", accepted)] : []),
            ],
          },
        ],
      },
      // The letter numbers its own sections.
      ...RIDER_TERMS.map((s) => ({
        title: s.title.replace(/^\d+\.\s*/, ""),
        blocks: [{ bullets: s.points }],
      })),
    ],
    closing:
      "**Rider:** I have read this agreement, or it was read to me in a language I understand, and I accept it. I will wear my protective gear, ride safely, keep my licence and insurance valid, and report any accident. **Guarantor:** I know the Rider, and I agree to pay any cash they collect for Parcela and do not hand in.",
    signers: [
      { heading: "The rider", name: name || "Name: ______________________", role: "Signature above" },
      { heading: "For Parcela", name: SIGNATORY, role: "Signature above" },
      { heading: "Guarantor", name: printable(rider?.guarantorName ?? "") || "Name: ______________________", role: "Signature above" },
      { heading: "Witness", name: "Name: ______________________", role: "Signature above" },
    ],
    maxPages: 6,
    documentTitle: name ? `Rider Agreement – ${name}` : "Rider Agreement",
    fileName: name
      ? `Parcela Rider Agreement - ${name.replace(/[\\/:*?"<>|]+/g, " ").trim()}.pdf`
      : "Parcela Rider Agreement - blank.pdf",
  });
}
