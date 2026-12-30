/**
 * The developer / setup guide as an A4 PDF on Parcela's letterhead (the same design
 * as the agreement letters), with real, selectable text, so a developer can copy the
 * code straight out of it.
 */
import type { DeveloperGuide } from "@/lib/developer-guide";
import {
  addLetterFonts,
  BODY,
  BOTTOM,
  FOREST,
  HAIRLINE,
  INK,
  ink,
  LEFT,
  letterFooters,
  letterHeader,
  letterTitle,
  loadLetterKit,
  RIGHT,
  rule,
  TOP,
  WIDTH,
  type Pdf,
} from "@/lib/letter-design";
import type { DeliveryBusinessRow } from "@/lib/platform-api";

const SIZE = 10;
const LINE = 5.4;
/** Behind inline code and code blocks. */
const TINT = "#eef6f4";
const CODE_BG = "#f7faf9";
/** Room on each side of inline code, so its tint doesn't touch the words around it. */
const CODE_PAD = 0.8;

/* ---------- the guide's Markdown, as blocks ---------- */

type Block =
  | { type: "h1" | "h2" | "h3"; text: string }
  | { type: "p"; lines: string[] }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "code"; lang: string; lines: string[] }
  | { type: "table"; rows: string[][] };

function parse(md: string): Block[] {
  const blocks: Block[] = [];
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.startsWith("```")) code.push(lines[i++]!);
      i++;
      blocks.push({ type: "code", lang, lines: code });
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.startsWith("|")) {
        const cells = lines[i]!.split("|").slice(1, -1).map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      blocks.push({ type: "table", rows });
    } else if (/^#{1,3} /.test(line)) {
      const level = line.indexOf(" ");
      blocks.push({ type: (["h1", "h2", "h3"] as const)[level - 1]!, text: line.slice(level + 1) });
      i++;
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i]!) : lines[i]!.startsWith("- "))) {
        items.push(lines[i++]!.replace(/^(- |\d+\. )/, ""));
      }
      blocks.push({ type: ordered ? "ol" : "ul", items });
    } else if (line.trim() === "") {
      i++;
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== "" && !/^(#|```|\||- |\d+\. )/.test(lines[i]!)) {
        para.push(lines[i++]!.replace(/ {2}$/, ""));
      }
      blocks.push({ type: "p", lines: para });
    }
  }
  return blocks;
}

/** Code uses a standard PDF font, which only has Latin-1 characters. */
const latin = (s: string) =>
  s
    .replace(/→/g, ">")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x00-\xFF…–—·•]/g, "");

/* ---------- rich text: **bold** and `code` inside a line ---------- */

type Style = "normal" | "bold" | "code";
type Run = { text: string; style: Style };

function runs(text: string, base: Style = "normal"): Run[] {
  const out: Run[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of latin(text).matchAll(re)) {
    if (m.index! > last) out.push({ text: latin(text).slice(last, m.index), style: base });
    out.push(m[0].startsWith("`") ? { text: m[0].slice(1, -1), style: "code" } : { text: m[0].slice(2, -2), style: "bold" });
    last = m.index! + m[0].length;
  }
  const rest = latin(text).slice(last);
  if (rest) out.push({ text: rest, style: base });
  return out;
}

export async function buildGuidePdf(guide: DeveloperGuide, business?: DeliveryBusinessRow): Promise<Pdf> {
  const [{ jsPDF }, kit] = await Promise.all([import("jspdf"), loadLetterKit()]);
  const doc: Pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: latin(guide.title), subject: "Parcela delivery", author: "Parcela", creator: "Parcela" });
  addLetterFonts(doc, kit);

  const header = () => letterHeader(doc, kit, guide.forDeveloper ? ["Pickup & Delivery", "for Developers"] : ["Pickup & Delivery", "for Businesses"]);
  let y = TOP;
  const font = (style: Style, size: number) => {
    if (style === "code") {
      doc.setFont("courier", "bold");
      doc.setFontSize(size * 0.95);
    } else ink(doc, size, BODY, style === "bold");
  };
  const newPage = () => {
    doc.addPage();
    header();
    y = TOP;
  };
  /** Starts a new page unless `h` more millimetres fit. y is always the next baseline. */
  const ensure = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };

  type Seg = Run & { w: number };
  /** Lay rich text out in lines no wider than maxW. */
  function wrap(parts: Run[], size: number, maxW: number) {
    const lines: Seg[][] = [[]];
    let lineW = 0;
    for (const part of parts) {
      part.text.split(/(\s+)/).filter(Boolean).forEach((token, t, all) => {
        font(part.style, size);
        const space = /^\s+$/.test(token);
        let tw = doc.getTextWidth(token);
        if (part.style === "code" && !space) tw += (t === 0 ? CODE_PAD : 0) + (t === all.length - 1 ? CODE_PAD : 0);
        let line = lines[lines.length - 1]!;
        if (space && line.length === 0) return;
        if (!space && lineW + tw > maxW && line.length) {
          while (line.length && /^\s+$/.test(line[line.length - 1]!.text)) lineW -= line.pop()!.w;
          lines.push((line = []));
          lineW = 0;
        }
        let text = token;
        // A word longer than the line (a long URL): break it by characters.
        while (!space && tw > maxW) {
          let n = text.length;
          while (n > 1 && doc.getTextWidth(text.slice(0, n)) > maxW - lineW) n--;
          line.push({ text: text.slice(0, n), style: part.style, w: doc.getTextWidth(text.slice(0, n)) });
          lines.push((line = []));
          lineW = 0;
          text = text.slice(n);
          tw = doc.getTextWidth(text);
        }
        line.push({ text, style: part.style, w: tw });
        lineW += tw;
      });
    }
    return lines.filter((l, n) => l.length || n === 0);
  }

  function drawLine(segs: Seg[], x: number, baseline: number, size: number, color: string) {
    const line: Seg[] = [];
    for (const seg of segs) {
      const last = line[line.length - 1];
      if (last && last.style === seg.style) {
        last.text += seg.text;
        last.w += seg.w;
      } else line.push({ ...seg });
    }
    let cx = x;
    for (const seg of line) {
      font(seg.style, size);
      if (seg.style === "code" && seg.text.trim()) {
        doc.setFillColor(TINT);
        doc.roundedRect(cx + CODE_PAD * 0.4, baseline - size * 0.3, seg.w - CODE_PAD * 0.8, size * 0.42, 0.6, 0.6, "F");
        doc.setTextColor(FOREST);
        doc.text(seg.text, cx + CODE_PAD, baseline);
      } else {
        doc.setTextColor(color);
        doc.text(seg.text, cx, baseline);
      }
      cx += seg.w;
    }
  }

  function richText(text: string, x: number, maxW: number, size = SIZE, lh = LINE, color = BODY, mark?: (at: number) => void) {
    wrap(runs(text), size, maxW).forEach((line, n) => {
      ensure(0);
      if (n === 0) mark?.(y);
      drawLine(line, x, y, size, color);
      y += lh;
    });
  }

  /* ---------- title and details ---------- */

  const blocks = parse(guide.markdown);
  const meta = blocks[1]?.type === "p" ? blocks[1].lines : [];
  const body = blocks.filter((b, i) => !(i === 0 && b.type === "h1") && !(i === 1 && b.type === "p"));
  const facts = meta
    .map((l) => /^\*\*(.+?):\*\*\s*(.*)$/.exec(l))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ label: latin(m[1]!), value: latin(m[2]!) }));

  header();
  y = letterTitle(doc, {
    kicker: guide.forDeveloper ? "Developer guide" : "Setup guide",
    title: latin(guide.cover?.name ?? business?.name ?? guide.title),
    date: facts.find((f) => f.label === "Prepared")?.value ?? "",
  });
  const about = guide.cover
    ? `${guide.cover.subtitle}.`
    : business?.setupType === "your-website"
      ? "How to connect the website checkout to Parcela delivery."
      : business?.setupType === "shopify-woocommerce"
        ? "How to connect the Shopify or WooCommerce store to Parcela delivery."
        : "How to send your orders to Parcela.";
  richText(
    guide.forDeveloper ? `${about} This guide has no order key in it, so it is safe to forward. **Parcela sends the key separately.**` : about,
    LEFT,
    WIDTH,
    10.5,
    5.95,
  );
  y += 3.5;
  // The business's name and the date are already in the title.
  const rows = facts.filter((f) => f.label !== "Prepared" && f.label !== "Business");
  rows.forEach((f, i) => {
    ink(doc, SIZE, BODY);
    const lines = doc.splitTextToSize(f.value, 125) as string[];
    doc.text(f.label, LEFT, y);
    for (const line of lines) {
      doc.text(line, RIGHT, y, { align: "right" });
      y += LINE;
    }
    const last = i === rows.length - 1;
    rule(doc, LEFT, RIGHT, y - 2, last ? FOREST : HAIRLINE, last ? 0.5 : 0.3);
    y += 4.4;
  });

  /* ---------- the guide ---------- */

  /** Room a block needs before it may start here, so headings and "Reply:" stay with what follows. */
  const opening = (i: number): number => {
    const b = body[i];
    if (!b) return 0;
    if (b.type === "h1" || b.type === "h2") return 12.6 + opening(i + 1);
    if (b.type === "h3") return 8 + opening(i + 1);
    if (b.type === "code") return 5 + 4 * (b.lines.length <= 14 ? b.lines.length : 6);
    if (b.type === "table") return b.rows.length <= 7 ? 9 * b.rows.length : 20;
    if (b.type === "p" && (body[i + 1]?.type === "code" || body[i + 1]?.type === "table")) return LINE * 2 + opening(i + 1);
    return LINE;
  };

  let section = 0;
  body.forEach((b, idx) => {
    switch (b.type) {
      case "h1":
      case "h2": {
        // "Step 1: Get the areas" keeps its own number, because the text refers to it.
        const step = /^(Step \d+): (.+)$/.exec(b.text);
        const label = step ? step[1]! : String(++section).padStart(2, "0");
        // Keep a heading with the start of what follows it.
        ensure(opening(idx));
        if (y > TOP) y += 5;
        ink(doc, 12, FOREST, true);
        doc.text(label, LEFT, y);
        const titleX = LEFT + doc.getTextWidth(label) + 3;
        ink(doc, 12, INK, true);
        doc.text(latin(step ? step[2]! : b.text), titleX, y);
        y += 7.6;
        break;
      }
      case "h3": {
        ensure(opening(idx));
        y += 1.6;
        // Headings are one weight: `code` marks in them are dropped.
        ink(doc, 10.5, INK, true);
        doc.text(latin(b.text).replace(/[`*]/g, ""), LEFT, y);
        y += 6.4;
        break;
      }
      case "p":
        // "Reply:" stays with the code under it.
        ensure(opening(idx));
        for (const line of b.lines) richText(line, LEFT, WIDTH);
        y += 1.8;
        break;
      case "ul":
      case "ol":
        b.items.forEach((item, n) => {
          const box = /^\[( |x)\] /.test(item);
          richText(box ? item.slice(4) : item, LEFT + 6, WIDTH - 6, SIZE, LINE, BODY, (at) => {
            if (box) {
              doc.setDrawColor(FOREST);
              doc.setLineWidth(0.4);
              doc.rect(LEFT + 0.6, at - 2.9, 3.2, 3.2, "S");
            } else if (b.type === "ol") {
              ink(doc, SIZE, BODY);
              doc.text(`${n + 1}.`, LEFT + 1, at);
            } else {
              doc.setFillColor(BODY);
              doc.circle(LEFT + 2.5, at - 1.2, 0.6, "F");
            }
          });
          y += 0.8;
        });
        y += 1.4;
        break;
      case "code": {
        const size = 8;
        const lh = 4;
        const pad = 5;
        doc.setFont("courier", "normal");
        doc.setFontSize(size);
        const max = Math.floor((WIDTH - 2 * pad) / doc.getTextWidth("M"));
        const lines = b.lines.flatMap((l) => {
          let t = latin(l);
          const indent = (/^\s*/.exec(t)?.[0] ?? "") + "    ";
          const parts: string[] = [];
          while (t.length > max) {
            const cut = Math.max(t.lastIndexOf(" ", max - 1), t.lastIndexOf(",", max - 2) + 1);
            const at = cut > indent.length + 8 ? cut : max;
            parts.push(t.slice(0, at).trimEnd());
            t = indent + t.slice(at).trimStart();
          }
          parts.push(t);
          return parts;
        });
        // From here y is the top of the box, not a baseline.
        y -= 2.6;
        while (lines.length) {
          if (!lines[0]!.trim()) {
            lines.shift();
            continue;
          }
          const room = () => Math.floor((BOTTOM + 2 - y - 9) / lh);
          // Short examples stay in one piece; long ones may run over the page.
          if (room() < (lines.length <= 14 ? lines.length : 6)) {
            newPage();
            y -= 4;
          }
          const chunk = lines.splice(0, Math.max(1, room()));
          const h = chunk.length * lh + 6;
          doc.setFillColor(CODE_BG);
          doc.setDrawColor(HAIRLINE);
          doc.setLineWidth(0.3);
          doc.rect(LEFT, y, WIDTH, h, "FD");
          doc.setFillColor(FOREST);
          doc.rect(LEFT, y, WIDTH, 0.9, "F");
          doc.setFont("courier", "normal");
          doc.setFontSize(size);
          doc.setTextColor(INK);
          chunk.forEach((l, k) => doc.text(l, LEFT + pad, y + 6.2 + k * lh));
          y += h + 2;
        }
        y += 5.6;
        break;
      }
      case "table": {
        const [head, ...rest] = b.rows;
        if (!head) break;
        const size = 9.3;
        const lh = 4.9;
        const between = 5;
        const textW = (c: string, bold: boolean) =>
          runs(c, bold ? "bold" : "normal").reduce((sum, r) => {
            font(r.style, size);
            return sum + doc.getTextWidth(r.text) + (r.style === "code" ? 2 * CODE_PAD : 0);
          }, 0);
        const natural = head.map((_, k) => Math.max(...b.rows.map((r, n) => textW(r[k] ?? "", n === 0))) + between + 0.5);
        const widths = [...natural];
        const total = natural.reduce((a, c) => a + c, 0);
        if (total > WIDTH) {
          // Short columns keep their width; the long ones share what is left.
          const fair = WIDTH / head.length;
          const fixed = natural.filter((n) => n <= fair).reduce((a, c) => a + c, 0);
          const longTotal = natural.filter((n) => n > fair).reduce((a, c) => a + c, 0);
          natural.forEach((n, k) => (widths[k] = n <= fair ? n : ((WIDTH - fixed) * n) / longTotal));
          // Never narrower than the column's longest word; the widest column gives up the room.
          const widest = widths.indexOf(Math.max(...widths));
          head.forEach((_, k) => {
            const word = Math.max(...b.rows.flatMap((r, n) => (r[k] ?? "").split(/\s+/).map((w) => textW(w.replace(/[`*]/g, ""), n === 0)))) + between + 1;
            if (k === widest || widths[k]! >= word) return;
            widths[widest]! -= word - widths[k]!;
            widths[k] = word;
          });
        } else {
          widths[widths.length - 1]! += WIDTH - total;
        }
        const layout = (cells: string[], bold: boolean) =>
          cells.map((c, k) => wrap(runs(c, bold ? "bold" : "normal"), size, widths[k]! - (k === cells.length - 1 ? 0 : between)));
        const drawRow = (cells: string[], top: boolean, last: boolean) => {
          const laid = layout(cells, top);
          const h = Math.max(...laid.map((l) => l.length)) * lh;
          if (y + h - lh + 2.4 > BOTTOM) {
            newPage();
            if (!top) drawRow(head, true, false);
          }
          let cx = LEFT;
          laid.forEach((lines, k) => {
            lines.forEach((line, n) => drawLine(line, cx, y + n * lh, size, top ? INK : BODY));
            cx += widths[k]!;
          });
          y += h;
          rule(doc, LEFT, RIGHT, y - 2.3, top || last ? FOREST : HAIRLINE, last ? 0.5 : 0.3);
          y += 2.9;
        };
        // Short tables stay on one page.
        const height = b.rows.reduce((sum, r, n) => sum + Math.max(...layout(r, n === 0).map((l) => l.length)) * lh + 2.9, 0);
        ensure(b.rows.length <= 7 ? height - lh : 20);
        drawRow(head, true, false);
        rest.forEach((r, n) => drawRow(r, false, n === rest.length - 1));
        y += 2.6;
        break;
      }
    }
  });

  letterFooters(doc, kit);
  return doc;
}
