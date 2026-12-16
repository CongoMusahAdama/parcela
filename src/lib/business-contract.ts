import type { DeliveryBusinessRow, PickupPoint, SetupType } from "@/lib/platform-api";
import { splitPlace } from "@/lib/city-places";
import { WHATSAPP_DISPLAY } from "@/lib/landing-contact";

/**
 * The Delivery Service Agreement each business signs, as a PDF filled in with
 * their details. Wording approved by the owner on 16 December 2026: change the
 * terms here only with their agreement.
 */

type Pdf = import("jspdf").jsPDF;

const SIGNATORY = "Congo Musah Adama";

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

type Section = { title: string; blocks: Block[] };

/** `**bold**` marks bold words. */
function contractSections(b: DeliveryBusinessRow, pickups: PickupPoint[]): Section[] {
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
            [pickups.length > 1 ? "Pickup places" : "Pickup place", pickups.map(place)],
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
            "Collects from the agreed pickup place and delivers to the customer’s address, in the cities Parcela covers",
            "Gives every delivery a tracking link and code, and sends updates to the Business and its customer",
          ],
        },
      ],
    },
    {
      title: "How a Delivery Works",
      blocks: [
        {
          steps: [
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
            ["Within Sekondi-Takoradi, by size and distance", ["GHS 20 to GHS 50"]],
            ["Between cities, and all other routes", ["Confirmed before each pickup"]],
            ["Setting up the Business on Parcela", ["Free"]],
          ],
        },
        {
          text: "The delivery fee is paid to Parcela by Mobile Money, by the customer or the Business, before the parcel is picked up. **Nobody should pay the rider.** Parcela does not collect the price of the goods from customers. Parcela will give the Business 14 days’ notice before changing its prices.",
        },
      ],
    },
    {
      title: "What the Business Does",
      blocks: [
        {
          bullets: [
            "Gives the correct customer name, phone number and address",
            "Has the parcel packed, sealed and labelled when the rider arrives",
            "Tells Parcela before pickup if a parcel is fragile, or worth more than GHS 500",
            "Tells Parcela when a pickup place or phone number changes",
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
          text: "Parcela is responsible for a parcel from pickup until it is delivered. If it is lost or damaged in that time, Parcela refunds the delivery fee and pays the proven cost of the item, up to **GHS 500** per parcel, unless a higher amount was agreed in writing before pickup.",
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
          text: "This agreement starts when both parties sign. Either party can end it with 7 days’ written notice, and WhatsApp counts as writing. Orders already picked up are completed, and money owed is paid. Parcela can pause service at once for unpaid fees, fraud or banned items. Other changes must be agreed by both parties in writing.",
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

const INK = "#133f3e";
const FOREST = "#1f7a6c";
const BODY = "#27343a";
const MUTED = "#6b7280";
const LEFT = 15;
const RIGHT = 195;
const WIDTH = RIGHT - LEFT;
const TOP = 36;
const BOTTOM = 278;

/** The letter must fit two pages: the first of these that does is used. */
const MAX_PAGES = 2;
const DENSITIES = [
  { SIZE: 10, LINE: 5 },
  { SIZE: 9.5, LINE: 4.7 },
  { SIZE: 9.5, LINE: 4.4 },
  { SIZE: 9, LINE: 4.2 },
] as const;

const FONTS = [
  ["montserrat-400.ttf", "Montserrat", "normal"],
  ["montserrat-600.ttf", "MontserratSemi", "normal"],
  ["montserrat-700.ttf", "Montserrat", "bold"],
  ["syne-700.ttf", "Syne", "bold"],
] as const;

async function fetchBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not load the contract design. Check your internet and try again.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The letter's fonts have no ɛ/ɔ, which would silently vanish from a name. */
const printable = (s: string) =>
  s.replace(/ɛ/g, "e").replace(/Ɛ/g, "E").replace(/ɔ/g, "o").replace(/Ɔ/g, "O").replace(/\s+/g, " ").trim();

export function contractFileName(b: Pick<DeliveryBusinessRow, "name">) {
  const name = b.name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `Parcela Agreement - ${name}.pdf`;
}

export async function buildBusinessContract(business: DeliveryBusinessRow, date = new Date()): Promise<File> {
  const [{ jsPDF }, icon, ...fonts] = await Promise.all([
    import("jspdf"),
    fetchBase64("/icons/icon-192.png"),
    ...FONTS.map(([file]) => fetchBase64(`/fonts/${file}`)),
  ]);
  const draw = (density: (typeof DENSITIES)[number]) => {
    const pdf: Pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    drawContract(pdf, business, date, icon, fonts, density);
    return pdf;
  };
  let pdf = draw(DENSITIES[0]);
  for (const density of DENSITIES.slice(1)) {
    if (pdf.getNumberOfPages() <= MAX_PAGES) break;
    pdf = draw(density);
  }
  return new File([pdf.output("blob")], contractFileName(business), { type: "application/pdf" });
}

function drawContract(
  pdf: Pdf,
  business: DeliveryBusinessRow,
  date: Date,
  icon: string,
  fonts: string[],
  { SIZE, LINE }: (typeof DENSITIES)[number],
) {
  /** Gaps shrink with the line height. */
  const gap = (mm: number) => (mm * LINE) / 5.3;
  FONTS.forEach(([file, family, style], i) => {
    pdf.addFileToVFS(file, fonts[i]!);
    pdf.addFont(file, family, style);
  });

  const ink = (size: number, color: string, bold: boolean | "semi" = false) => {
    if (bold === "semi") pdf.setFont("MontserratSemi", "normal");
    else pdf.setFont("Montserrat", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  };
  const rule = (x1: number, x2: number, at: number, color: string, width: number) => {
    pdf.setDrawColor(color);
    pdf.setLineWidth(width);
    pdf.line(x1, at, x2, at);
  };
  const kicker = (text: string, x: number, at: number) => {
    ink(8, FOREST, "semi");
    pdf.text(text.toUpperCase(), x, at, { charSpace: 0.35 });
  };

  const header = () => {
    pdf.addImage(icon, "PNG", LEFT, 14, 12, 12);
    pdf.setFont("Syne", "bold");
    pdf.setFontSize(21);
    pdf.setTextColor(INK);
    pdf.text("Parcela", LEFT + 15, 22.6);
    pdf.setFillColor(FOREST);
    pdf.rect(134, 13, 61, 6.6, "F");
    ink(8.5, MUTED);
    pdf.text(["Pickup & Delivery", "for Businesses"], RIGHT, 25, { align: "right", lineHeightFactor: 1.5 });
  };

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
    ink(SIZE, BODY);
    const space = pdf.getTextWidth(" ");
    let x = 0;
    for (const { word, bold } of words) {
      ink(SIZE, BODY, bold);
      const w = pdf.getTextWidth(word);
      if (x > 0 && x + w > width) {
        lines.push([]);
        x = 0;
      }
      lines[lines.length - 1]!.push({ word, bold, x });
      x += w + space;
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

  const name = printable(business.name);
  const pickups = business.pickupPoints?.length
    ? business.pickupPoints
    : [{ area: business.area, address: business.address ?? "" }];

  header();
  kicker("Agreement letter", LEFT, y);
  y += 8.5;
  ink(19, INK, true);
  pdf.text("Delivery Service Agreement", LEFT, y);
  ink(10, INK, true);
  pdf.text(date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), RIGHT, y, { align: "right" });
  y += 8.5;
  paragraph(
    `This letter sets out the terms agreed between **Parcela** and **${name}** (the Business) for picking up and delivering the Business’s parcels to its customers.`,
  );

  /** Height of a block's first piece, so a heading never sits alone at the foot of a page. */
  const firstPiece = (block: Block) => {
    if ("text" in block) return wrap(block.text, WIDTH).length * LINE;
    if ("rows" in block) return gap(9) * Math.min(block.rows.length, 3);
    return 3 * LINE;
  };

  contractSections(business, pickups).forEach((section, i) => {
    room(gap(12.5) + firstPiece(section.blocks[0]!));
    y += gap(4.5);
    const number = String(i + 1).padStart(2, "0");
    ink(11.5, FOREST, true);
    pdf.text(number, LEFT, y);
    const titleX = LEFT + pdf.getTextWidth(number) + 3;
    ink(11.5, INK, true);
    pdf.text(section.title, titleX, y);
    y += gap(6.5);
    section.blocks.forEach((block, n) => {
      if (n > 0) y += gap(1.2);
      if ("text" in block) paragraph(block.text);
      else if ("bullets" in block)
        block.bullets.forEach((text) => {
          paragraph(text, 6, (at) => {
            pdf.setFillColor(BODY);
            pdf.circle(LEFT + 2.5, at - 1.2, 0.5, "F");
          });
          y += 0.6;
        });
      else if ("steps" in block)
        block.steps.forEach((text, s) => {
          paragraph(text, 6, (at) => {
            ink(SIZE, BODY);
            pdf.text(`${s + 1}.`, LEFT + 1, at);
          });
          y += 0.6;
        });
      else
        block.rows.forEach(([label, values], r) => {
          ink(SIZE, BODY, "semi");
          const lines = values.flatMap((v) => pdf.splitTextToSize(printable(v), 95) as string[]);
          lines.forEach((line, l) => {
            room(LINE + gap(2));
            if (l === 0) {
              ink(SIZE, BODY);
              pdf.text(label, LEFT, y);
            }
            ink(SIZE, BODY, "semi");
            pdf.text(line, RIGHT, y, { align: "right" });
            y += LINE;
          });
          const last = r === block.rows.length - 1;
          rule(LEFT, RIGHT, y - gap(2.6), last ? FOREST : "#e5e7eb", last ? 0.4 : 0.25);
          y += gap(2.6);
        });
    });
  });

  // The closing line and both signatures always stay together.
  room(LINE + 47);
  y += gap(3);
  paragraph("By signing below, both parties agree to the terms in this letter.");
  y += 3;
  const column = (WIDTH - 15) / 2;
  const top = y;
  [
    ["Parcela", SIGNATORY, "For Parcela"],
    [name, "Name: ______________________", "For the Business"],
  ].forEach(([party, signer, role], i) => {
    const x = LEFT + i * (column + 15);
    ink(8, FOREST, "semi");
    const title = (pdf.splitTextToSize(`FOR ${party!.toUpperCase()}`, column * 0.75) as string[]).slice(0, 2);
    title.forEach((line, l) => kicker(line, x, top + l * 4));
    rule(x, x + column, top + 16, INK, 0.4);
    ink(SIZE, INK, true);
    pdf.text(signer!, x, top + 21);
    ink(9, MUTED);
    pdf.text(role!, x, top + 25.5);
    rule(x, x + column, top + 34, "#9ca3af", 0.25);
    ink(9, MUTED);
    pdf.text("Date", x, top + 38);
  });

  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    ink(8.5, "#4b5563");
    pdf.text(`WhatsApp ${WHATSAPP_DISPLAY}`, LEFT, 285);
    pdf.text("Track: useparcela.com/track", 105, 285, { align: "center" });
    pdf.text("useparcela.com", RIGHT, 285, { align: "right" });
    ink(8, MUTED);
    pdf.text(`Page ${p} of ${pages}`, LEFT, 291);
    pdf.setFillColor(FOREST);
    pdf.rect(149, 293.4, 61, 3.6, "F");
  }

  pdf.setProperties({ title: `Delivery Service Agreement – ${name}`, author: "Parcela" });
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
