import type { DeliveryBusinessRow, PickupPoint, SetupType } from "@/lib/platform-api";
import { parcelaPickupFor, pickupName } from "@/lib/business-pickup";
import { splitPlace } from "@/lib/city-places";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { DEFAULT_LOCATIONS, type ParcelaLocation } from "@/lib/locations";
import {
  addLetterFonts,
  BODY,
  BOTTOM,
  FOREST,
  HAIRLINE,
  INK,
  ink as setInk,
  kicker as drawKicker,
  LEFT,
  letterFooters,
  letterHeader,
  letterTitle,
  loadLetterKit,
  MUTED,
  RIGHT,
  rule as drawRule,
  TOP,
  WIDTH,
  type LetterKit,
  type Pdf,
} from "@/lib/letter-design";

/**
 * The Delivery Service Agreement each business agrees to, as a PDF filled in with
 * their details. Wording approved by the owner on 16 December 2026 (payment terms on 28 and 30 December, pickup point and agreeing on WhatsApp and payment online unless agreed otherwise on 31 December 2026): change the
 * terms here only with their agreement.
 */

export const SIGNATORY = "Congo Musah Adama";

const ORDERS_BY: Record<SetupType, string> = {
  "your-website": "The Business’s website checkout",
  "shopify-woocommerce": "The Business’s online store",
  instagram: "“Deliver with Parcela” link",
  whatsapp: "WhatsApp",
  "sms-alerts": "SMS order alerts",
};

type Block =
  | { rows: [string, string[]][] }
  | { text: string }
  | { bullets: string[] }
  | { steps: string[] };

export type Section = { title: string; blocks: Block[] };

/** A letter in Parcela's agreement design. */
export type Letter = {
  title: string;
  /** Two short lines at the top right. */
  strap: [string, string];
  date: string;
  intro: string;
  sections: Section[];
  /** How each person agrees: nobody signs. */
  agree: { heading: string; text: string; /** Sent to Parcela on WhatsApp; they add their name. */ message?: string }[];
  /** Text shrinks a little to fit this many pages. */
  maxPages: number;
  documentTitle: string;
  fileName: string;
};

/** Who the customer pays: each contract shows only the way this business chose. */
const PAYMENT_TERMS: Record<NonNullable<DeliveryBusinessRow["paymentMode"]>, string> = {
  "fee-only":
    "**Delivery fee only.** The Business collects the price of its goods itself. The customer pays Parcela the delivery fee only, online through Paystack, by Mobile Money or card. The rider does not collect money, unless Parcela has agreed it for that order. Parcela does not collect money for the goods.",
  "one-payment":
    "**One payment.** The customer pays Parcela one amount for the goods and the delivery, online through Paystack, when they buy. The rider does not collect money, unless Parcela has agreed it for that order. Parcela keeps the delivery fee, and the price of the goods goes to the Business’s Mobile Money or bank account once the customer has paid in full. **For online payments, the Business pays the payment company’s fee, now 1.95% of the whole amount the customer pays (goods and delivery). It is taken from the price of the goods before the money is sent.** Online payments usually arrive on the next working day. If Parcela has agreed to cash for an order, the Business is paid after the rider has handed the cash to Parcela. The Business gives Parcela the correct price of the goods with each order, and does not charge the customer for them again. If goods are returned after Parcela has sent the money, the Business refunds the customer.",
  "business-collects":
    "**Business collects all.** The customer pays the Business for both the goods and the delivery. The Business then pays Parcela the delivery fee by Mobile Money **within 2 days of delivery.** The rider collects no money from the customer.",
};

/** `**bold**` marks bold words. */
function contractSections(b: DeliveryBusinessRow, pickups: PickupPoint[], hub: ParcelaLocation | null): Section[] {
  const place = ({ area, address }: PickupPoint) => {
    const { city, place: town } = splitPlace(area);
    return [address?.trim(), town.trim(), city].filter(Boolean).join(", ");
  };
  return [
    {
      title: "Business Details",
      blocks: [
        {
          rows: [
            ...(b.contactName ? ([["Contact person", [b.contactName]]] as [string, string[]][]) : []),
            ["Phone", [b.phone]],
            ...(b.email ? ([["Email", [b.email]]] as [string, string[]][]) : []),
            ...(hub ? ([["Pickup point", [pickupName(hub)]]] as [string, string[]][]) : []),
            [hub ? "Business address" : pickups.length > 1 ? "Pickup places" : "Pickup place", pickups.map(place)],
            ["How orders reach Parcela", [ORDERS_BY[b.setupType]]],
          ],
        },
      ],
    },
    {
      title: "What Parcela Does",
      blocks: [
        {
          bullets: [
            "Receives the Business’s orders in the way shown above",
            hub
              ? "Receives the Business’s packed parcels at the Parcela pickup point and delivers them to the customer’s address, in the cities Parcela covers"
              : "Collects from the agreed pickup place and delivers to the customer’s address, in the cities Parcela covers",
            "Gives every delivery a tracking link and code, and sends updates to the Business and its customer",
          ],
        },
      ],
    },
    {
      title: "How a Delivery Works",
      blocks: [
        {
          steps: hub ? [
            "The Business packs the order and sends it to Parcela. It gets a tracking code.",
            "Parcela confirms the price.",
            "The Business brings the parcel to the Parcela pickup point shown above. **Parcela checks the tracking code and marks the parcel as arrived.**",
            "A rider takes it to the customer, and the order is marked delivered.",
          ] : [
            "The order reaches Parcela and gets a tracking code.",
            "Parcela confirms the price and sends the Business a pickup code.",
            "The rider arrives and says the pickup code. **The Business only hands the parcel to a rider who gives the correct code.**",
            "The rider delivers to the customer, and the order is marked delivered.",
          ],
        },
      ],
    },
    {
      title: "Prices and Payment",
      blocks: [
        {
          rows: [
            ["Within Sekondi-Takoradi, any parcel size", ["GHS 30 to GHS 65"]],
            ["Between cities, and all other routes", ["Confirmed before each pickup"]],
            ["Setting up the Business on Parcela", ["Free"]],
          ],
        },
        {
          text: "The delivery fee is Parcela’s charge for each delivery. Payments to Parcela are made by Mobile Money or card through Parcela’s payment link or page. Parcela will give the Business 14 days’ notice before changing its prices. **Riders do not collect money from customers, unless Parcela has agreed it for that order and the Parcela app shows the amount.**",
        },
        {
          text: PAYMENT_TERMS[b.paymentMode ?? "fee-only"],
        },
      ],
    },
    {
      title: "What the Business Does",
      blocks: [
        {
          bullets: [
            "Gives the correct customer name, phone number and address",
            hub
              ? "Brings each parcel to the Parcela pickup point packed, sealed and labelled"
              : "Has the parcel packed, sealed and labelled when the rider arrives",
            "Tells Parcela before pickup if a parcel is fragile, or worth more than GHS 500",
            hub ? "Tells Parcela when its address or phone number changes" : "Tells Parcela when a pickup place or phone number changes",
            "Deals with customers on the quality, price and return of its goods",
          ],
        },
      ],
    },
    {
      title: "What We Do Not Carry",
      blocks: [
        {
          text: "Cash, illegal drugs, weapons, explosives or flammable items, live animals, stolen or fake goods, and anything else that is against the law in Ghana. Parcela may refuse or open a parcel it has good reason to believe contains any of these, and may report it to the police.",
        },
      ],
    },
    {
      title: "Failed Deliveries and Cancellations",
      blocks: [
        {
          bullets: [
            "If the customer cannot be reached, the rider calls and waits 10 minutes. Parcela then contacts the Business.",
            "A second trip, or a return to the Business, is charged as a new delivery, unless the failure was Parcela’s fault.",
            "Parcela keeps an undelivered parcel for up to 7 days while the Business decides what to do.",
            "Cancelling is free before a rider sets off. After that, half of the delivery fee is due. If Parcela cancels, any fee paid is refunded in full.",
          ],
        },
      ],
    },
    {
      title: "Lost or Damaged Parcels",
      blocks: [
        {
          text: `Parcela is responsible for a parcel from ${hub ? "when it receives it at the Parcela pickup point" : "pickup"} until it is delivered. If it is lost or damaged in that time, Parcela refunds the delivery fee and pays the proven cost of the item, up to **GHS 500** per parcel, unless a higher amount was agreed in writing before pickup.`,
        },
        {
          text: "The Business reports the problem within 48 hours of delivery, or of the expected delivery date, with photos and proof of cost. Parcela replies within 5 working days. Parcela does not pay for damage caused by poor packing, or for items in section 06. These limits do not apply to theft or deliberate damage by Parcela or its riders.",
        },
      ],
    },
    {
      title: "Delivery Times",
      blocks: [
        {
          text: "Delivery times are estimates. Parcela tells the Business early about delays caused by traffic, weather, road closures or wrong addresses.",
        },
      ],
    },
    {
      title: "Data Protection",
      blocks: [
        {
          text: "Customer names, phone numbers and addresses are used only to deliver orders and keep records. Neither party sells them. Both follow the Data Protection Act, 2012 (Act 843).",
        },
      ],
    },
    {
      title: "Ending or Changing This Agreement",
      blocks: [
        {
          text: "This agreement starts when the Business sends the “I agree” message shown at the end. Either party can end it with 7 days’ written notice, and WhatsApp counts as writing. Orders already picked up are completed, and money owed is paid. Parcela can pause service at once for unpaid fees, fraud or banned items. Other changes must be agreed by both parties in writing.",
        },
      ],
    },
    {
      title: "Disagreements",
      blocks: [
        {
          text: "Both parties first try to settle any problem by talking. If that fails within 14 days, the laws of Ghana apply and either party may go to court in Ghana.",
        },
      ],
    },
  ];
}

/* ---- Drawing (A4, millimetres) ---- */

/** Text sizes, largest first: the first that fits the letter's page limit is used. */
const DENSITIES = [
  { SIZE: 10.5, LINE: 5.95 },
  { SIZE: 10, LINE: 5.4 },
  { SIZE: 9.5, LINE: 4.9 },
] as const;

/** The letter's fonts have no ɛ/ɔ, which would silently vanish from a name. */
export const printable = (s: string) =>
  s.replace(/ɛ/g, "e").replace(/Ɛ/g, "E").replace(/ɔ/g, "o").replace(/Ɔ/g, "O").replace(/\s+/g, " ").trim();

export function contractFileName(b: Pick<DeliveryBusinessRow, "name">) {
  const name = b.name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `Parcela Agreement - ${name}.pdf`;
}

export const letterDate = (date: Date) =>
  date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function buildBusinessContract(
  business: DeliveryBusinessRow,
  date = new Date(),
  locations: ParcelaLocation[] = DEFAULT_LOCATIONS,
): Promise<File> {
  const name = printable(business.name);
  const pickups = business.pickupPoints?.length
    ? business.pickupPoints
    : [{ area: business.area, address: business.address ?? "" }];
  return buildLetter({
    title: "Delivery Service Agreement",
    strap: ["Pickup & Delivery", "for Businesses"],
    date: letterDate(date),
    intro: `This letter sets out the terms agreed between **Parcela** and **${name}** (the Business) for picking up and delivering the Business’s parcels to its customers.`,
    sections: contractSections(business, pickups, parcelaPickupFor(business, locations)),
    agree: [
      {
        heading: name,
        text: `To agree, the Business sends this message to Parcela on WhatsApp, **${WHATSAPP_DISPLAY},** from its own number, **${business.phone}.** The message counts as the Business’s signature.`,
        message: `I AGREE to the Parcela Delivery Service Agreement of ${letterDate(date)}. Business: ${name}. My full name:`,
      },
    ],
    maxPages: 3,
    documentTitle: `Delivery Service Agreement – ${name}`,
    fileName: contractFileName(business),
  });
}

export async function buildLetter(letter: Letter): Promise<File> {
  const [{ jsPDF }, kit] = await Promise.all([import("jspdf"), loadLetterKit()]);
  const draw = (density: (typeof DENSITIES)[number]) => {
    const pdf: Pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    drawLetter(pdf, letter, kit, density);
    return pdf;
  };
  let pdf = draw(DENSITIES[0]);
  for (const density of DENSITIES.slice(1)) {
    if (pdf.getNumberOfPages() <= letter.maxPages) break;
    pdf = draw(density);
  }
  return new File([pdf.output("blob")], letter.fileName, { type: "application/pdf" });
}

function drawLetter(pdf: Pdf, letter: Letter, kit: LetterKit, { SIZE, LINE }: (typeof DENSITIES)[number]) {
  /** Gaps shrink with the line height. */
  const gap = (mm: number) => (mm * LINE) / 5.95;
  addLetterFonts(pdf, kit);
  const ink = (size: number, color: string, bold: boolean | "semi" = false) => setInk(pdf, size, color, bold);
  const rule = (x1: number, x2: number, at: number, color: string, width: number) => drawRule(pdf, x1, x2, at, color, width);
  const kicker = (text: string, x: number, at: number) => drawKicker(pdf, text, x, at);
  const header = () => letterHeader(pdf, kit, letter.strap);

  let y = TOP;
  const room = (height: number) => {
    if (y + height <= BOTTOM) return;
    pdf.addPage();
    header();
    y = TOP;
  };

  /** Splits `**bold**` text into lines of styled words that fit `width`. */
  const wrap = (text: string, width: number) => {
    const words = text
      .split("**")
      .flatMap((part, i) => part.split(" ").filter(Boolean).map((word) => ({ word, bold: i % 2 === 1 })));
    const lines: { word: string; bold: boolean; x: number }[][] = [[]];
    let x = 0;
    for (const { word, bold } of words) {
      ink(SIZE, BODY, bold);
      const w = pdf.getTextWidth(word);
      if (x > 0 && x + w > width) {
        lines.push([]);
        x = 0;
      }
      lines[lines.length - 1]!.push({ word, bold, x });
      // A bold space is wider: measured in the word's own style, as it is drawn.
      x += w + pdf.getTextWidth(" ");
    }
    return lines;
  };
  const paragraph = (text: string, indent = 0, mark?: (at: number) => void) => {
    const lines = wrap(text, WIDTH - indent);
    room(lines.length * LINE);
    mark?.(y);
    for (const line of lines) {
      // Neighbouring words in one style are drawn together, so the text copies cleanly.
      for (let i = 0; i < line.length; ) {
        let end = i + 1;
        while (end < line.length && line[end]!.bold === line[i]!.bold) end++;
        ink(SIZE, BODY, line[i]!.bold);
        pdf.text(line.slice(i, end).map((w) => w.word).join(" "), LEFT + indent + line[i]!.x, y);
        i = end;
      }
      y += LINE;
    }
  };

  header();
  y = letterTitle(pdf, { kicker: "Agreement letter", title: letter.title, date: letter.date });
  paragraph(letter.intro);

  /** Height of a block's first piece, so a heading never sits alone at the foot of a page. */
  const firstPiece = (block: Block) => {
    if ("text" in block) return wrap(block.text, WIDTH).length * LINE;
    if ("rows" in block) return gap(10.9) * Math.min(block.rows.length, 3);
    return 3 * LINE;
  };

  letter.sections.forEach((section, i) => {
    room(gap(13.6) + firstPiece(section.blocks[0]!));
    if (y > TOP) y += gap(6);
    const number = String(i + 1).padStart(2, "0");
    ink(12, FOREST, true);
    pdf.text(number, LEFT, y);
    const titleX = LEFT + pdf.getTextWidth(number) + 3;
    ink(12, INK, true);
    pdf.text(section.title, titleX, y);
    y += gap("rows" in section.blocks[0]! ? 9.4 : 7.6);
    section.blocks.forEach((block, n) => {
      if (n > 0) y += gap(2);
      if ("text" in block) paragraph(block.text);
      else if ("bullets" in block)
        block.bullets.forEach((text) => {
          paragraph(text, 6, (at) => {
            pdf.setFillColor(BODY);
            pdf.circle(LEFT + 2.5, at - 1.25, 0.6, "F");
          });
          y += gap(0.85);
        });
      else if ("steps" in block)
        block.steps.forEach((text, s) => {
          paragraph(text, 6, (at) => {
            ink(SIZE, BODY);
            pdf.text(`${s + 1}.`, LEFT + 1, at);
          });
          y += gap(0.85);
        });
      else
        block.rows.forEach(([label, values], r) => {
          ink(SIZE, BODY);
          const lines = values.flatMap((v) => pdf.splitTextToSize(printable(v), 95) as string[]);
          lines.forEach((line, l) => {
            room(LINE + gap(1));
            if (l === 0) {
              ink(SIZE, BODY);
              pdf.text(label, LEFT, y);
            }
            pdf.text(line, RIGHT, y, { align: "right" });
            y += LINE;
          });
          const last = r === block.rows.length - 1;
          rule(LEFT, RIGHT, y - gap(2.25), last ? FOREST : HAIRLINE, last ? 0.5 : 0.3);
          y += gap(4.95);
        });
    });
  });

  // How to agree stays together on one page.
  const PAD = 5;
  const boxLines = (message: string) => {
    ink(SIZE, INK, "semi");
    return pdf.splitTextToSize(`${message} (type your name)`, WIDTH - PAD * 2) as string[];
  };
  const agreeHeight = letter.agree.reduce(
    (sum, a) =>
      sum + 6 + wrap(a.text, WIDTH).length * LINE + (a.message ? boxLines(a.message).length * LINE + PAD * 2 + 9 : 0) + gap(5),
    0,
  );
  room(gap(20) + agreeHeight + 18);
  if (y > TOP) y += gap(6);
  ink(12, FOREST, true);
  const last = String(letter.sections.length + 1).padStart(2, "0");
  pdf.text(last, LEFT, y);
  const lastX = LEFT + pdf.getTextWidth(last) + 3;
  ink(12, INK, true);
  pdf.text("How to Agree: No Signature Needed", lastX, y);
  y += gap(9);
  for (const { heading, text, message } of letter.agree) {
    kicker(heading, LEFT, y);
    y += 6;
    paragraph(text);
    if (message) {
      const lines = boxLines(message);
      const height = lines.length * LINE + PAD * 2 + 5;
      const top = y - 2;
      pdf.setFillColor("#eef6f4");
      pdf.roundedRect(LEFT, top, WIDTH, height, 2, 2, "F");
      ink(SIZE, INK, "semi");
      lines.forEach((line, l) => pdf.text(line, LEFT + PAD, top + PAD + 3 + l * LINE));
      ink(8.5, FOREST, "semi");
      pdf.text("Reading this on a phone? Tap this box to open WhatsApp.", LEFT + PAD, top + height - 3.5);
      pdf.link(LEFT, top, WIDTH, height, { url: whatsappLink(`${message} `) });
      y = top + height + 6;
    }
    y += gap(3);
  }
  kicker("For Parcela", LEFT, y);
  ink(SIZE, INK, true);
  pdf.text(SIGNATORY, LEFT, y + 6);
  ink(SIZE, MUTED);
  pdf.text("Parcela agrees to these terms by sending this letter.", LEFT, y + 11.5);

  letterFooters(pdf, kit);
  pdf.setProperties({ title: letter.documentTitle, author: "Parcela" });
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
