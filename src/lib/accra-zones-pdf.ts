/**
 * The Accra delivery fees as a designed A4 PDF to send to businesses: a Parcela
 * band, then each zone in its colour with every place, its distance from the
 * pickup and its fee.
 */
import type { jsPDF as JsPDF } from "jspdf";
import { PARCELA_SUPPORT_PHONE } from "@/lib/developer-guide";
import type { Range } from "@/lib/accra-zones";

type Rgb = [number, number, number];
const INK: Rgb = [14, 59, 54];
const LEAF: Rgb = [139, 224, 122];
const BODY: Rgb = [36, 62, 57];
const MUTED: Rgb = [110, 128, 124];
const RULE: Rgb = [207, 229, 202];

const PAGE_W = 210;
const PAGE_H = 297;
const X = 18;
const W = PAGE_W - 2 * X;
const BOTTOM = PAGE_H - 22;

const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (c: Rgb, amount: number): Rgb =>
  c.map((v) => Math.round(255 - (255 - v) * amount)) as Rgb;
/** The standard PDF fonts only have Latin-1 characters. */
const latin = (s: string) => s.replace(/–/g, "-").replace(/[^\x00-\xFF]/g, "");
const fee = (r: Range | undefined) =>
  !r ? "On request" : r[0] === r[1] ? `GHS ${r[0]}` : `GHS ${r[0]} - ${r[1]}`;

export type FeeSheetZone = {
  name: string;
  label: string;
  color: string;
  places: { name: string; km: number | null; range?: Range }[];
};

export async function buildFeeSheetPdf(opts: {
  /** "Accra" or "Sekondi-Takoradi". */
  city?: string;
  pickup: string;
  zones: FeeSheetZone[];
  date: Date;
  /** e.g. "Mon–Fri 07:00–09:00 and 16:00–19:00: add GHS 2 to 5". */
  busyNote?: string;
}): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const city = opts.city ?? "Accra";
  let y = 0;

  /* ---------- band ---------- */
  const bandH = 56;
  doc.setFillColor(...INK);
  doc.rect(0, 0, PAGE_W, bandH, "F");
  doc.setFillColor(...LEAF);
  doc.rect(0, bandH, PAGE_W, 1.6, "F");

  // The Parcela box mark, drawn from the logo's 100×112 outline.
  const s = 0.1;
  const lx = X;
  const ly = 13;
  const p = (a: number, b: number) => [lx + a * s, ly + b * s] as const;
  doc.setDrawColor(...LEAF);
  doc.setLineWidth(1);
  const hex: [number, number][] = [
    [50, 8],
    [88, 29],
    [88, 71],
    [50, 92],
    [12, 71],
    [12, 29],
  ];
  hex.forEach((pt, i) =>
    doc.line(...p(...pt), ...p(...hex[(i + 1) % hex.length]!)),
  );
  for (const [a, b, c, d] of [
    [12, 29, 50, 50],
    [50, 50, 88, 29],
    [50, 50, 50, 92],
    [12, 64, 12, 106],
  ] as const) {
    doc.line(...p(a, b), ...p(c, d));
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("PARCELA", lx + 13, ly + 7.4, { charSpace: 1.4 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...LEAF);
  doc.text("useparcela.com", PAGE_W - X, ly + 7.4, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("DELIVERY FEES", X, 35, { charSpace: 0.9 });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text(latin(`${city} delivery prices`), X, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(214, 238, 209);
  doc.text(
    latin(`Pickup in ${opts.pickup} · price per delivery, any parcel size`),
    X,
    51,
  );
  const when = opts.date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  doc.setFontSize(8.5);
  doc.text(latin(`Prices from ${when}`), PAGE_W - X, 51, { align: "right" });

  /* ---------- zones at a glance ---------- */
  y = bandH + 9;
  const chipW = (W - 4 * 3) / 5;
  opts.zones.slice(0, 5).forEach((z, i) => {
    const c = rgb(z.color);
    const cx = X + i * (chipW + 3);
    const priced = z.places
      .map((pl) => pl.range)
      .filter((r): r is Range => Boolean(r));
    doc.setFillColor(...mix(c, 0.12));
    doc.roundedRect(cx, y, chipW, 17, 2, 2, "F");
    doc.setFillColor(...c);
    doc.rect(cx, y + 2, 1.4, 13, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...c);
    doc.text(latin(z.name), cx + 4, y + 6.5);
    doc.setFontSize(8.5);
    doc.setTextColor(...BODY);
    doc.text(
      priced.length
        ? fee([
            Math.min(...priced.map((r) => r[0])),
            Math.max(...priced.map((r) => r[1])),
          ])
        : "On request",
      cx + 4,
      y + 12.5,
    );
  });
  y += 25;

  /* ---------- each zone ---------- */
  const rowH = 7;
  const colKm = X + W - 46;
  const head = (z: FeeSheetZone, c: Rgb, more: boolean) => {
    doc.setFillColor(...c);
    doc.roundedRect(X, y, W, 10, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    const title = latin(z.name + (more ? " (continued)" : ""));
    doc.text(title, X + 4, y + 6.8);
    const titleW = doc.getTextWidth(title);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(latin(z.label), X + 4 + titleW + 3, y + 6.6);
    doc.text("Distance", colKm, y + 6.6, { align: "right" });
    doc.text("Delivery fee", X + W - 4, y + 6.6, { align: "right" });
    y += 12;
  };
  for (const z of opts.zones) {
    const c = rgb(z.color);
    if (y + 12 + rowH * 2 > BOTTOM) {
      doc.addPage();
      y = 20;
    }
    head(z, c, false);
    z.places.forEach((pl, i) => {
      if (y + rowH > BOTTOM) {
        doc.addPage();
        y = 20;
        head(z, c, true);
      }
      if (i % 2 === 0) {
        doc.setFillColor(...mix(c, 0.06));
        doc.rect(X, y, W, rowH, "F");
      }
      doc.setFillColor(...c);
      doc.circle(X + 4, y + rowH / 2, 0.9, "F");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(...BODY);
      doc.text(latin(pl.name), X + 8, y + 4.8);
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(
        pl.km == null ? "" : pl.km === 0 ? "pickup point" : `about ${pl.km} km`,
        colKm,
        y + 4.8,
        { align: "right" },
      );
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...(pl.range ? INK : MUTED));
      doc.text(fee(pl.range), X + W - 4, y + 4.8, { align: "right" });
      y += rowH;
    });
    y += 6;
  }

  /* ---------- notes ---------- */
  const notes = [
    `Distances are by road from ${opts.pickup}, rounded.`,
    `Pickup somewhere else in ${city}? We price it by distance. Call or WhatsApp ${PARCELA_SUPPORT_PHONE} for the fee.`,
    "Places marked On request: ask us and we confirm the fee before the rider comes.",
    ...(opts.busyNote ? [`Busy hours, ${opts.busyNote}.`] : []),
  ];
  const boxH = 10 + notes.length * 5.2;
  if (y + boxH > BOTTOM) {
    doc.addPage();
    y = 20;
  }
  doc.setFillColor(238, 248, 236);
  doc.roundedRect(X, y, W, boxH, 2.5, 2.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text("Good to know", X + 5, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...BODY);
  notes.forEach((n, i) => {
    doc.setFillColor(...INK);
    doc.circle(X + 6, y + 11.6 + i * 5.2, 0.7, "F");
    doc.text(latin(n), X + 9, y + 12.5 + i * 5.2, { maxWidth: W - 14 });
  });

  /* ---------- footer on every page ---------- */
  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.3);
    doc.line(X, PAGE_H - 14, PAGE_W - X, PAGE_H - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(latin(`Parcela · ${city} delivery prices`), X, PAGE_H - 9.5);
    doc.text(
      `${PARCELA_SUPPORT_PHONE} · useparcela.com     Page ${n} of ${pages}`,
      PAGE_W - X,
      PAGE_H - 9.5,
      { align: "right" },
    );
  }
  return doc;
}
