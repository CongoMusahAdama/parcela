import { PARCELA_SUPPORT_PHONE } from "@/lib/developer-guide";
import { WHATSAPP_DISPLAY } from "@/lib/landing-contact";

/**
 * Parcela's letterhead, shared by the business agreement, the rider agreement and
 * the developer guide so they look like one family: A4, in millimetres.
 */
export type Pdf = import("jspdf").jsPDF;

export const INK = "#133f3e";
export const FOREST = "#1f7a6c";
export const BODY = "#2a2e35";
export const MUTED = "#5d626b";
export const HAIRLINE = "#e6e6e6";
export const LEFT = 15;
export const RIGHT = 195;
export const WIDTH = RIGHT - LEFT;
/** First baseline under the header, and the lowest the text may go. */
export const TOP = 46.4;
export const BOTTOM = 268;

const FONTS = [
  ["montserrat-400.ttf", "Montserrat", "normal"],
  ["montserrat-600.ttf", "MontserratSemi", "normal"],
  ["montserrat-700.ttf", "Montserrat", "bold"],
  ["syne-700.ttf", "Syne", "bold"],
] as const;

async function fetchBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not load the letter design. Check your internet and try again.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export type LetterKit = { logo: string; phone: string; chat: string; web: string; fonts: string[] };

/** The logo, footer icons and fonts, loaded once per document. */
export async function loadLetterKit(): Promise<LetterKit> {
  const [logo, phone, chat, web, ...fonts] = await Promise.all([
    fetchBase64("/icons/icon-512.png"),
    ...["phone", "chat", "web"].map((n) => fetchBase64(`/icons/letter/${n}.png`)),
    ...FONTS.map(([file]) => fetchBase64(`/fonts/${file}`)),
  ]);
  return { logo: logo!, phone: phone!, chat: chat!, web: web!, fonts };
}

export function addLetterFonts(pdf: Pdf, kit: LetterKit) {
  FONTS.forEach(([file, family, style], i) => {
    pdf.addFileToVFS(file, kit.fonts[i]!);
    pdf.addFont(file, family, style);
  });
}

export function ink(pdf: Pdf, size: number, color: string, bold: boolean | "semi" = false) {
  if (bold === "semi") pdf.setFont("MontserratSemi", "normal");
  else pdf.setFont("Montserrat", bold ? "bold" : "normal");
  pdf.setFontSize(size);
  pdf.setTextColor(color);
}

export function rule(pdf: Pdf, x1: number, x2: number, at: number, color: string, width: number) {
  pdf.setDrawColor(color);
  pdf.setLineWidth(width);
  pdf.line(x1, at, x2, at);
}

/** Small spaced-out capitals above a title or a signature. */
export function kicker(pdf: Pdf, text: string, x: number, at: number) {
  ink(pdf, 8.5, FOREST, "semi");
  pdf.text(text.toUpperCase(), x, at, { charSpace: 0.55 });
}

/** Logo on the left, the green block and two short lines on the right. */
export function letterHeader(pdf: Pdf, kit: LetterKit, strap: [string, string]) {
  // The picture has white space around the mark: placed so the mark itself starts at the margin.
  pdf.addImage(kit.logo, "PNG", LEFT - 3.9, 11.8, 17.8, 17.8, "parcela-logo", "FAST");
  pdf.setFont("Syne", "bold");
  pdf.setFontSize(22);
  pdf.setTextColor(INK);
  pdf.text("Parcela", LEFT + 13.4, 23.4);
  pdf.setFillColor(FOREST);
  pdf.rect(133.9, 12.5, 61.1, 7, "F");
  ink(pdf, 9, MUTED);
  pdf.text(strap[0], RIGHT, 26.1, { align: "right" });
  pdf.text(strap[1], RIGHT, 31.2, { align: "right" });
}

/** The kicker, the title and the date. Returns the next baseline. */
export function letterTitle(pdf: Pdf, input: { kicker: string; title: string; date: string }) {
  kicker(pdf, input.kicker, LEFT, TOP + 0.4);
  ink(pdf, 11, INK, true);
  const dateWidth = pdf.getTextWidth(input.date);
  // A long title gets smaller rather than running into the date.
  let size = 22;
  ink(pdf, size, INK, true);
  while (size > 13 && pdf.getTextWidth(input.title) > WIDTH - dateWidth - 8) {
    size -= 0.5;
    pdf.setFontSize(size);
  }
  pdf.text(input.title, LEFT, TOP + 10.2);
  ink(pdf, 11, INK, true);
  pdf.text(input.date, RIGHT, TOP + 10.2, { align: "right" });
  return TOP + 21.6;
}

/** Contacts, page number and the green corner, on every page. Call it last. */
export function letterFooters(pdf: Pdf, kit: LetterKit) {
  const pages = pdf.getNumberOfPages();
  const whatsapp = `WhatsApp ${WHATSAPP_DISPLAY}`;
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    ink(pdf, 9, BODY);
    const webX = RIGHT - pdf.getTextWidth("useparcela.com");
    const items = [
      [kit.phone, "phone", LEFT, PARCELA_SUPPORT_PHONE],
      [kit.chat, "chat", 90, whatsapp],
      [kit.web, "web", webX - 5.4, "useparcela.com"],
    ] as const;
    for (const [image, alias, x, text] of items) {
      pdf.addImage(image, "PNG", x, 275.9, 4, 4, `letter-${alias}`, "FAST");
      pdf.text(text, x + 5.4, 279.2);
    }
    ink(pdf, 8, MUTED);
    pdf.text(`Page ${p} of ${pages}`, LEFT, 289.9);
    pdf.setFillColor(FOREST);
    pdf.rect(155, 292, 55, 5, "F");
  }
}
