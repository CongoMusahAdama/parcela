/**
 * The developer / setup guide as a designed A4 PDF: a Parcela cover band, the
 * business's details, then the guide with real (selectable) text, so a
 * developer can copy the code straight out of it.
 */
import type { jsPDF as JsPDF } from "jspdf";
import type { DeveloperGuide } from "@/lib/developer-guide";
import { PARCELA_SUPPORT_PHONE } from "@/lib/developer-guide";
import type { DeliveryBusinessRow } from "@/lib/platform-api";

const INK: Rgb = [14, 59, 54];
const MID: Rgb = [26, 107, 94];
const LEAF: Rgb = [139, 224, 122];
const TINT: Rgb = [238, 248, 236];
const RULE: Rgb = [207, 229, 202];
const BODY: Rgb = [36, 62, 57];
const MUTED: Rgb = [110, 128, 124];
const CODE_TEXT: Rgb = [233, 247, 230];
type Rgb = [number, number, number];

const PAGE_W = 210;
const PAGE_H = 297;
const X = 18;
const W = PAGE_W - 2 * X;
/** Room on each side of inline code, so its tint doesn't touch the words around it. */
const CODE_PAD = 0.8;
const TOP = 20;
const BOTTOM = PAGE_H - 22;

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

/** The standard PDF fonts only have Latin-1 characters. */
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

export async function buildGuidePdf(guide: DeveloperGuide, business?: DeliveryBusinessRow): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: latin(guide.title), subject: "Parcela delivery", author: "Parcela", creator: "Parcela" });
  doc.setLineJoin("round");
  doc.setLineCap("round");

  let y = TOP;
  const font = (style: Style, size: number) => {
    if (style === "code") doc.setFont("courier", "bold");
    else doc.setFont("helvetica", style === "bold" ? "bold" : "normal");
    doc.setFontSize(style === "code" ? size * 0.9 : size);
  };
  const newPage = () => {
    doc.addPage();
    y = TOP;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };

  /** Lay rich text out in lines no wider than maxW. */
  function wrap(parts: Run[], size: number, maxW: number) {
    type Seg = Run & { w: number };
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
    return lines.filter((l, i) => l.length || i === 0);
  }

  function drawLine(segs: { text: string; style: Style; w: number }[], x: number, baseline: number, size: number, color: Rgb) {
    const line: { text: string; style: Style; w: number }[] = [];
    for (const seg of segs) {
      const last = line[line.length - 1];
      if (last && last.style === seg.style) {
        last.text += seg.text;
        last.w += seg.w;
      }
      else line.push({ ...seg });
    }
    let cx = x;
    for (const seg of line) {
      font(seg.style, size);
      font(seg.style, size);
      if (seg.style === "code" && seg.text.trim()) {
        doc.setFillColor(...TINT);
        doc.roundedRect(cx + CODE_PAD * 0.4, baseline - size * 0.3, seg.w - CODE_PAD * 0.8, size * 0.42, 0.6, 0.6, "F");
        doc.setTextColor(...MID);
        doc.text(seg.text, cx + CODE_PAD, baseline);
      } else {
        doc.setTextColor(...(seg.style === "bold" ? INK : color));
        doc.text(seg.text, cx, baseline);
      }
      cx += seg.w;
    }
  }

  /** A paragraph of rich text; returns its height. */
  function richText(text: string, x: number, maxW: number, size = 9.8, lh = 4.9, color: Rgb = BODY, base: Style = "normal") {
    const lines = wrap(runs(text, base), size, maxW);
    for (const line of lines) {
      ensure(lh);
      drawLine(line, x, y + lh * 0.72, size, color);
      y += lh;
    }
  }

  /* ---------- cover band ---------- */

  const blocks = parse(guide.markdown);
  const meta = blocks[1]?.type === "p" ? blocks[1].lines : [];
  const body = blocks.filter((b, i) => !(i === 0 && b.type === "h1") && !(i === 1 && b.type === "p"));

  const bandH = 58;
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
  hex.forEach((pt, i) => {
    const next = hex[(i + 1) % hex.length]!;
    doc.line(...p(...pt), ...p(...next));
  });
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
  doc.setTextColor(...LEAF);
  doc.text(guide.forDeveloper ? "DEVELOPER GUIDE" : "SETUP GUIDE", X, 36, { charSpace: 0.9 });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(21);
  const name = doc.splitTextToSize(latin(guide.cover?.name ?? business?.name ?? guide.title), W) as string[];
  doc.text(name[0] ?? "", X, 45);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(214, 238, 209);
  doc.text(
    guide.cover
      ? guide.cover.subtitle
      : business?.setupType === "your-website"
      ? "Connect the website checkout to Parcela delivery"
      : business?.setupType === "shopify-woocommerce"
        ? "Connect the Shopify or WooCommerce store to Parcela delivery"
        : "How to send your orders to Parcela",
    X,
    52,
  );

  /* ---------- the business's details ---------- */

  y = bandH + 8;
  const facts = meta
    .map((l) => /^\*\*(.+?):\*\*\s*(.*)$/.exec(l))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ label: m[1]!.toUpperCase(), value: latin(m[2]!) }));
  if (facts.length) {
    const colW = W / facts.length;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const valueLines = facts.map((f) => doc.splitTextToSize(f.value, colW - 8) as string[]);
    const boxH = 12 + Math.max(...valueLines.map((v) => v.length)) * 4.4;
    doc.setFillColor(...TINT);
    doc.roundedRect(X, y, W, boxH, 2.5, 2.5, "F");
    facts.forEach((f, i) => {
      const cx = X + 5 + i * colW;
      if (i > 0) {
        doc.setDrawColor(...RULE);
        doc.setLineWidth(0.3);
        doc.line(cx - 5, y + 4, cx - 5, y + boxH - 4);
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...MID);
      doc.text(f.label, cx, y + 7, { charSpace: 0.4 });
      doc.setFontSize(9.5);
      doc.setTextColor(...INK);
      doc.text(valueLines[i]!, cx, y + 12.4, { lineHeightFactor: 1.3 });
    });
    y += boxH + 4;
  }

  if (guide.forDeveloper) {
    // A plain warning that the key is not in here, so the PDF can be forwarded.
    const note = "This guide has no order key in it, so it is safe to forward. Parcela sends the key separately.";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    const lines = doc.splitTextToSize(note, W - 12) as string[];
    const h = lines.length * 4.2 + 6;
    doc.setFillColor(255, 248, 225);
    doc.roundedRect(X, y, W, h, 2, 2, "F");
    doc.setFillColor(214, 158, 46);
    doc.rect(X, y, 1.4, h, "F");
    doc.setTextColor(120, 82, 10);
    doc.text(lines, X + 5, y + 5.2, { lineHeightFactor: 1.35 });
    y += h + 2;
  }

  /* ---------- the guide ---------- */

  body.forEach((b, idx) => {
    const next = body[idx + 1];
    switch (b.type) {
      case "h1":
      case "h2": {
        // Keep a heading with the start of what follows it.
        ensure(10 + (next?.type === "code" || next?.type === "table" ? 24 : 14));
        y += 6;
        doc.setFillColor(...LEAF);
        doc.roundedRect(X, y - 0.2, 1.6, 6.2, 0.8, 0.8, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13.5);
        doc.setTextColor(...INK);
        doc.text(latin(b.text), X + 4.5, y + 4.8);
        y += 10.5;
        break;
      }
      case "h3":
        ensure(next?.type === "code" ? 42 : 18);
        y += 2.5;
        richText(b.text, X, W, 10.5, 5.4, MID, "bold");
        y += 1.2;
        break;
      case "p":
        for (const line of b.lines) richText(line, X, W);
        y += 2.6;
        break;
      case "ul":
      case "ol":
        b.items.forEach((item, n) => {
          const box = /^\[( |x)\] /.exec(item);
          const text = box ? item.slice(4) : item;
          const lines = wrap(runs(text), 9.8, W - 7);
          ensure(4.9 * Math.min(lines.length, 2));
          const top = y;
          if (box) {
            doc.setDrawColor(...INK);
            doc.setLineWidth(0.4);
            doc.roundedRect(X + 0.4, top + 0.9, 3.4, 3.4, 0.6, 0.6, "S");
          } else if (b.type === "ol") {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(9.8);
            doc.setTextColor(...MID);
            doc.text(`${n + 1}.`, X + 0.4, top + 3.55);
          } else {
            doc.setFillColor(...MID);
            doc.circle(X + 1.7, top + 2.4, 0.75, "F");
          }
          richText(text, X + 7, W - 7);
          y += 1.1;
        });
        y += 1.6;
        break;
      case "code": {
        const size = 8;
        const lh = 3.85;
        doc.setFont("courier", "normal");
        doc.setFontSize(size);
        const cw = doc.getTextWidth("M");
        const max = Math.floor((W - 10) / cw);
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
        let first = true;
        while (lines.length) {
          let room = Math.floor((BOTTOM - y - 9) / lh);
          if (room < Math.min(4, lines.length)) {
            newPage();
            room = Math.floor((BOTTOM - y - 9) / lh);
          }
          const chunk = lines.splice(0, room);
          const label = first && Boolean(b.lang);
          const padTop = label ? 8.6 : 5.6;
          const h = chunk.length * lh + padTop + 2.4;
          doc.setFillColor(...INK);
          doc.roundedRect(X, y, W, h, 2.2, 2.2, "F");
          if (first && b.lang) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(6.5);
            doc.setTextColor(...LEAF);
            doc.text(b.lang === "js" ? "JAVASCRIPT" : b.lang.toUpperCase(), X + 5, y + 4.6, { charSpace: 0.5 });
          }
          doc.setFont("courier", "normal");
          doc.setFontSize(size);
          doc.setTextColor(...CODE_TEXT);
          chunk.forEach((l, k) => doc.text(l, X + 5, y + padTop + k * lh));
          y += h + 1.5;
          first = false;
        }
        y += 2;
        break;
      }
      case "table": {
        const [head, ...rows] = b.rows;
        if (!head) break;
        const size = 8.6;
        const lh = 4.2;
        const pad = 2.2;
        const textW = (c: string) =>
          runs(c).reduce((sum, r) => {
            font(r.style, size);
            return sum + doc.getTextWidth(r.text);
          }, 0);
        const natural = head.map((_, k) => Math.min(W * 0.6, Math.max(...b.rows.map((r) => textW(r[k] ?? ""))) + 2 * pad + 2));
        const widths = [...natural];
        if (natural.reduce((a, c) => a + c, 0) > W) {
          // Short columns keep their width; the long ones share what is left.
          const fair = W / head.length;
          const fixed = natural.filter((n) => n <= fair).reduce((a, c) => a + c, 0);
          const longTotal = natural.filter((n) => n > fair).reduce((a, c) => a + c, 0);
          natural.forEach((n, k) => (widths[k] = n <= fair ? n : ((W - fixed) * n) / longTotal));
        } else {
          widths[widths.length - 1]! += W - natural.reduce((a, c) => a + c, 0);
        }
        const layout = (cells: string[], bold: boolean) => cells.map((c, k) => wrap(runs(c, bold ? "bold" : "normal"), size, widths[k]! - 2 * pad));
        const drawRow = (cells: string[], header: boolean) => {
          const laid = layout(cells, header);
          const h = Math.max(...laid.map((l) => l.length)) * lh + 2 * pad - 0.6;
          if (y + h > BOTTOM) {
            newPage();
            if (!header) drawRow(head, true);
          }
          let cx = X;
          laid.forEach((lines, k) => {
            if (header) {
              doc.setFillColor(...TINT);
              doc.rect(cx, y, widths[k]!, h, "F");
            }
            doc.setDrawColor(...RULE);
            doc.setLineWidth(0.25);
            doc.rect(cx, y, widths[k]!, h, "S");
            lines.forEach((line, n) => drawLine(line, cx + pad, y + pad + 2.9 + n * lh, size, header ? INK : BODY));
            cx += widths[k]!;
          });
          y += h;
        };
        ensure(24);
        drawRow(head, true);
        rows.forEach((r) => drawRow(r, false));
        y += 4;
        break;
      }
    }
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
    doc.text(latin(`Parcela · ${guide.forDeveloper ? "Developer guide" : "Setup guide"}${business ? ` · ${business.name}` : ""}`), X, PAGE_H - 9.5);
    doc.text(`${PARCELA_SUPPORT_PHONE} · useparcela.com     Page ${n} of ${pages}`, PAGE_W - X, PAGE_H - 9.5, { align: "right" });
  }
  return doc;
}
