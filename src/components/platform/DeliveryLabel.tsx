"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Check, Download, FileDown, Loader2, Plus, Printer, Tag, X } from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { normalizeDeliveryCode } from "@/lib/delivery-tracking";
import type { DeliveryOrderRow } from "@/lib/platform-api";
import { showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

/*
 * Delivery label for the box, "Rider first" design in Parcela's greens.
 * Laid out at 384 × 576 CSS px, which is exactly 4 × 6 in (about 100 × 150 mm)
 * at 100% print scale. Saved as a JPEG at 300 dpi (1200 × 1800 px).
 *
 * Never on a label: the cash amount (it goes stale and tells people the rider
 * carries cash) and the customer's handover code (it proves delivery).
 */

const INK = "#0E3B36";
const LEAF = "#8BE07A";
const MID = "#1A6B5E";
const SITE = "https://www.useparcela.com";
/** The number printed on labels and seal stickers. */
export const LABEL_PHONE = "053 635 3665";

export type LabelPayment = "paid" | "pod" | "blank";

export type LabelData = {
  key: string;
  orderId: string | null;
  area: string;
  region: string;
  name: string;
  phone: string;
  address: string;
  gps: string;
  note: string;
  tracking: string;
  from: string;
  date: string;
  payment: LabelPayment;
};

let keySeq = 0;
const newKey = () => `l${Date.now().toString(36)}${(keySeq++).toString(36)}`;

export function blankLabel(): LabelData {
  return {
    key: newKey(),
    orderId: null,
    area: "",
    region: "",
    name: "",
    phone: "",
    address: "",
    gps: "",
    note: "",
    tracking: "",
    from: "",
    date: "",
    payment: "blank",
  };
}

const GPS_RE = /\b[A-Z]{2}-\d{3,4}-\d{3,4}\b/i;

export function labelFromOrder(row: DeliveryOrderRow): LabelData {
  const gps = (row.dropoffAddress.match(GPS_RE) ?? row.notes?.match(GPS_RE))?.[0]?.toUpperCase() ?? "";
  return {
    key: newKey(),
    orderId: row.id,
    area: row.dropoffArea,
    region: row.city,
    name: row.customerName,
    phone: row.customerPhone,
    address: row.dropoffAddress,
    gps,
    note: row.notes ?? "",
    tracking: row.reference,
    from: [row.businessName, row.pickupArea].filter(Boolean).join(" · "),
    date: new Date(row.createdAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    payment: row.paymentStatus === "paid" ? "paid" : "pod",
  };
}

/** A real tracking number opens that delivery; anything else opens the website. */
function qrTarget(tracking: string) {
  const code = normalizeDeliveryCode(tracking);
  return code ? `${SITE}/d/${code}` : SITE;
}

/** QR code drawn as one SVG path, so it stays sharp and needs no waiting. */
function qrPath(text: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { n, d };
}

function Logo({ size, color }: { size: number; color: string }) {
  return (
    <svg viewBox="0 0 100 112" aria-hidden style={{ width: size, height: size * 1.12, flexShrink: 0 }}>
      <path
        d="M50 8 L88 29 V71 L50 92 L12 71 V29 Z M12 29 L50 50 L88 29 M50 50 V92 M12 64 V106"
        fill="none"
        stroke={color}
        strokeWidth={10}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

const caps: React.CSSProperties = {
  fontSize: 9,
  fontWeight: 800,
  letterSpacing: "0.12em",
};
const mono = "var(--font-mono), ui-monospace, monospace";

/** A filled-in value, or a line to write on when it's empty. */
function Field({ label, value, height = 26, valueStyle }: { label: string; value: string; height?: number; valueStyle?: React.CSSProperties }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: value ? "baseline" : "flex-end",
        gap: 8,
        minHeight: height,
      }}
    >
      <span style={{ ...caps, width: 56, flexShrink: 0 }}>{label}</span>
      {value ? (
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 13,
            lineHeight: 1.35,
            overflowWrap: "anywhere",
            ...valueStyle,
          }}
        >
          {value}
        </span>
      ) : (
        <span
          style={{
            flex: 1,
            borderBottom: `1.2px solid ${INK}`,
            marginBottom: 3,
          }}
        />
      )}
    </div>
  );
}

function TickBox({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 11,
        fontWeight: 800,
      }}
    >
      <span
        style={{
          width: 13,
          height: 13,
          border: `2px solid ${INK}`,
          background: on ? INK : "transparent",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {on && (
          <svg viewBox="0 0 12 12" style={{ width: 10, height: 10 }} aria-hidden>
            <path d="M2 6.5 L5 9 L10 3" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {label}
    </span>
  );
}

/** The label itself, at print size (4 × 6 in). */
export function ShippingLabel({ data }: { data: LabelData }) {
  const qr = useMemo(() => qrPath(qrTarget(data.tracking)), [data.tracking]);
  const area = data.area.trim().toUpperCase();
  const tracking = normalizeDeliveryCode(data.tracking) ?? data.tracking.trim();
  return (
    <div
      style={{
        width: 384,
        height: 576,
        boxSizing: "border-box",
        background: "#ffffff",
        color: INK,
        fontFamily: "var(--font-body), ui-sans-serif, system-ui, sans-serif",
        border: `2.4px solid ${INK}`,
        borderRadius: 10,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          background: LEAF,
          padding: "11px 13px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            minWidth: 0,
          }}
        >
          <span style={caps}>AREA</span>
          {area ? (
            <span
              style={{
                fontSize: area.length > 9 ? 22 : 30,
                fontWeight: 800,
                lineHeight: 1.05,
                overflowWrap: "anywhere",
              }}
            >
              {area}
            </span>
          ) : (
            <span
              style={{
                width: 160,
                height: 30,
                borderBottom: `1.6px solid ${INK}`,
              }}
            />
          )}
          {data.region.trim() && <span style={{ fontSize: 10.5, fontWeight: 600 }}>{data.region}</span>}
        </div>
        <div
          style={{
            background: "#ffffff",
            borderRadius: 6,
            padding: "8px 11px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            flexShrink: 0,
          }}
        >
          <span style={caps}>PAYMENT</span>
          <TickBox on={data.payment === "paid"} label="PAID" />
          <TickBox on={data.payment === "pod"} label="PAY ON DELIVERY" />
        </div>
      </div>

      <div
        style={{
          padding: "11px 13px",
          borderBottom: `2.4px solid ${INK}`,
          display: "flex",
          flexDirection: "column",
          gap: 3,
        }}
      >
        <span style={{ ...caps, color: MID }}>DELIVER TO</span>
        {data.name.trim() ? (
          <span
            style={{
              fontSize: data.name.length > 18 ? 22 : 28,
              fontWeight: 800,
              lineHeight: 1.1,
              overflowWrap: "anywhere",
            }}
          >
            {data.name}
          </span>
        ) : (
          <span style={{ height: 32, borderBottom: `1.2px solid ${INK}` }} />
        )}
        <Field label="PHONE" value={data.phone.trim()} valueStyle={{ fontFamily: mono, fontWeight: 700, fontSize: 16 }} />
        {data.address.trim() ? (
          <Field label="ADDRESS" value={data.address.trim()} />
        ) : (
          <>
            <Field label="ADDRESS" value="" />
            <Field label="" value="" />
          </>
        )}
        <Field label="GPS" value={data.gps.trim()} valueStyle={{ fontFamily: mono, fontWeight: 700, fontSize: 12 }} />
      </div>

      <div style={{ padding: "5px 13px 9px", borderBottom: `2.4px solid ${INK}` }}>
        <Field label="NOTE" value={data.note.trim()} valueStyle={{ fontSize: 12 }} />
      </div>

      <div
        style={{
          display: "flex",
          gap: 14,
          padding: "11px 13px",
          flex: 1,
          alignItems: "center",
        }}
      >
        <svg
          viewBox={`0 0 ${qr.n} ${qr.n}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label="QR code"
          style={{ width: 124, height: 124, flexShrink: 0, display: "block" }}
        >
          <path d={qr.d} fill={INK} />
        </svg>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            flex: 1,
            minWidth: 0,
          }}
        >
          <span style={{ ...caps, color: MID }}>TRACKING NO.</span>
          {tracking ? (
            <span
              style={{
                fontFamily: mono,
                fontWeight: 700,
                fontSize: 20,
                lineHeight: 1,
              }}
            >
              {tracking}
            </span>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <span
                style={{
                  fontFamily: mono,
                  fontWeight: 700,
                  fontSize: 18,
                  marginRight: 2,
                }}
              >
                PD-
              </span>
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  style={{
                    width: 18,
                    height: 24,
                    border: `1.2px solid ${INK}`,
                  }}
                />
              ))}
            </div>
          )}
          <Field label="FROM" value={data.from.trim()} height={20} valueStyle={{ fontSize: 11.5 }} />
          <Field label="DATE" value={data.date.trim()} height={20} valueStyle={{ fontSize: 11.5 }} />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 13px",
          background: INK,
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Logo size={19} color={LEAF} />
          <span style={{ fontWeight: 800, fontSize: 13, letterSpacing: "0.26em" }}>PARCELA</span>
        </div>
        <span style={{ fontSize: 10.5, fontWeight: 700 }}>{LABEL_PHONE} · useparcela.com</span>
      </div>
    </div>
  );
}

/**
 * Seal sticker for the box flap, 200 × 60 mm: laid out at 756 × 227 CSS px,
 * exactly that size at 100% print scale. No tracking code: one design for
 * every box, and its QR code opens the website.
 */
export function SealSticker() {
  const qr = useMemo(() => qrPath(SITE), []);
  return (
    <div
      style={{
        width: 756,
        height: 227,
        boxSizing: "border-box",
        padding: "22px 28px",
        background: LEAF,
        color: INK,
        fontFamily: "var(--font-body), ui-sans-serif, system-ui, sans-serif",
        display: "flex",
        alignItems: "center",
        gap: 26,
        borderLeft: `6px dashed ${INK}`,
        borderRight: `6px dashed ${INK}`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 9,
          width: 113,
          flexShrink: 0,
        }}
      >
        <Logo size={60} color={INK} />
        <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: "0.26em" }}>PARCELA</span>
      </div>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <span
          style={{
            fontSize: 32,
            fontWeight: 800,
            letterSpacing: "-0.01em",
            lineHeight: 1,
          }}
        >
          SEALED BY PARCELA
        </span>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            lineHeight: 1.4,
            color: "#1A3F3A",
          }}
        >
          If this seal is broken, don&apos;t accept the parcel. Call <span style={{ whiteSpace: "nowrap" }}>{LABEL_PHONE}</span>.
        </span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          flexShrink: 0,
        }}
      >
        <div style={{ background: "#ffffff", padding: 9, borderRadius: 8 }}>
          <svg
            viewBox={`0 0 ${qr.n} ${qr.n}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label="QR code to useparcela.com"
            style={{ width: 112, height: 112, display: "block" }}
          >
            <path d={qr.d} fill={INK} />
          </svg>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700 }}>useparcela.com</span>
      </div>
    </div>
  );
}

const input =
  "font-body w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#1f7a6c] focus:ring-2 focus:ring-[#1f7a6c]/20";
const labelCls = "font-display mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500";
const btn = "font-display inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:opacity-60";

function fileName(l: LabelData) {
  const who = l.name.trim() || "blank";
  const where = l.area.trim() ? ` (${l.area.trim()})` : "";
  return `Parcela label - ${who}${where}`.replace(/[\\/:*?"<>|]/g, "");
}

/**
 * Make labels for one or more orders (or blank ones), change any detail by
 * hand, then download them as JPEG or PDF, or print them at 4 × 6 in.
 */
export function LabelMakerModal({ orders, initialIds, onClose }: { orders: DeliveryOrderRow[]; initialIds: string[]; onClose: () => void }) {
  const [labels, setLabels] = useState<LabelData[]>(() =>
    initialIds.flatMap((id) => {
      const row = orders.find((o) => o.id === id);
      return row ? [labelFromOrder(row)] : [];
    }),
  );
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState<"jpeg" | "pdf" | null>(null);
  const [printing, setPrinting] = useState<"labels" | "seal" | null>(null);
  const [tab, setTab] = useState<"labels" | "seal">("labels");
  const [copies, setCopies] = useState(1);
  const [mounted, setMounted] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    if (!printing) return;
    const t = window.setTimeout(() => {
      window.print();
      setPrinting(null);
    }, 300);
    return () => window.clearTimeout(t);
  }, [printing]);

  const current = labels[Math.min(active, labels.length - 1)];
  const addable = orders.filter((o) => o.status !== "cancelled" && !labels.some((l) => l.orderId === o.id));

  function add(l: LabelData) {
    setLabels((all) => [...all, l]);
    setActive(labels.length);
  }
  function remove(i: number) {
    setLabels((all) => all.filter((_, j) => j !== i));
    setActive((a) => Math.max(0, Math.min(a > i ? a - 1 : a, labels.length - 2)));
  }
  function update<K extends keyof LabelData>(field: K, value: LabelData[K]) {
    setLabels((all) => all.map((l, i) => (i === active ? { ...l, [field]: value } : l)));
  }

  async function capture(l: LabelData | "seal") {
    const el = sheet.current?.querySelector<HTMLElement>(l === "seal" ? "[data-seal] > div" : `[data-label="${l.key}"] > div`);
    if (!el) throw new Error("Not ready");
    const { toJpeg } = await import("html-to-image");
    return toJpeg(el, {
      pixelRatio: 3.125,
      quality: 0.95,
      backgroundColor: "#ffffff",
      cacheBust: true,
    });
  }

  async function downloadJpeg() {
    if (!current) return;
    setBusy("jpeg");
    try {
      const a = document.createElement("a");
      a.href = await capture(current);
      a.download = `${fileName(current)}.jpg`;
      a.click();
    } catch {
      await showValidationAlert({
        title: "Could not save the label",
        text: "Try Print instead.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (labels.length === 0) return;
    setBusy("pdf");
    try {
      const { jsPDF } = await import("jspdf");
      const size: [number, number] = [101.6, 152.4];
      const pdf = new jsPDF({
        unit: "mm",
        format: size,
        orientation: "portrait",
      });
      for (let i = 0; i < labels.length; i++) {
        if (i > 0) pdf.addPage(size, "portrait");
        pdf.addImage(await capture(labels[i]!), "JPEG", 0, 0, size[0], size[1]);
      }
      pdf.save(labels.length === 1 ? `${fileName(labels[0]!)}.pdf` : `Parcela labels (${labels.length}).pdf`);
    } catch {
      await showValidationAlert({
        title: "Could not make the PDF",
        text: "Try Print instead.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function downloadSeal(kind: "jpeg" | "pdf") {
    setBusy(kind);
    try {
      const jpg = await capture("seal");
      if (kind === "jpeg") {
        const a = document.createElement("a");
        a.href = jpg;
        a.download = "Parcela seal sticker (200x60mm).jpg";
        a.click();
      } else {
        const { jsPDF } = await import("jspdf");
        const size: [number, number] = [200, 60];
        const pdf = new jsPDF({
          unit: "mm",
          format: size,
          orientation: "landscape",
        });
        for (let i = 0; i < copies; i++) {
          if (i > 0) pdf.addPage(size, "landscape");
          pdf.addImage(jpg, "JPEG", 0, 0, size[0], size[1]);
        }
        pdf.save(copies === 1 ? "Parcela seal sticker (200x60mm).pdf" : `Parcela seal stickers (${copies}).pdf`);
      }
    } catch {
      await showValidationAlert({
        title: "Could not save the sticker",
        text: "Try Print instead.",
      });
    } finally {
      setBusy(null);
    }
  }

  const sealTab = tab === "seal";

  return (
    <>
      <PlatformModalShell
        onClose={onClose}
        eyebrow={sealTab ? "Seal sticker · 200 × 60 mm" : "Box labels · 4 × 6 in (100 × 150 mm)"}
        title={sealTab ? "Seal sticker" : "Delivery labels"}
        subtitle={
          sealTab
            ? "Goes across the box flap. The same sticker for every box."
            : "Change anything before you print. Empty fields print as lines to write on."
        }
        maxWidthClass="max-w-5xl"
        leading={
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
            <Tag className="size-5" />
          </span>
        }
        footer={
          sealTab ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-body text-xs text-stone-500">Print at 100% (actual size), in colour.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void downloadSeal("jpeg")}
                  disabled={busy !== null}
                  className={cn(btn, "border border-stone-200 bg-white text-stone-700 hover:border-stone-300")}
                >
                  {busy === "jpeg" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  Download JPEG
                </button>
                <button
                  type="button"
                  onClick={() => void downloadSeal("pdf")}
                  disabled={busy !== null}
                  className={cn(btn, "border border-stone-200 bg-white text-stone-700 hover:border-stone-300")}
                >
                  {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
                  {copies > 1 ? `${copies} copies (PDF)` : "Download PDF"}
                </button>
                <button
                  type="button"
                  onClick={() => setPrinting("seal")}
                  disabled={busy !== null}
                  className={cn(btn, "bg-[#1f7a6c] text-white hover:bg-[#133f3e]")}
                >
                  <Printer className="size-4" />
                  Print{copies > 1 ? ` ${copies}` : ""}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-body text-xs text-stone-500">
                {labels.length === 0
                  ? "No labels yet."
                  : `${labels.length} label${labels.length === 1 ? "" : "s"}. Print at 100% (actual size), in colour.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void downloadJpeg()}
                  disabled={!current || busy !== null}
                  className={cn(btn, "border border-stone-200 bg-white text-stone-700 hover:border-stone-300")}
                >
                  {busy === "jpeg" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  {labels.length > 1 ? "This label (JPEG)" : "Download JPEG"}
                </button>
                <button
                  type="button"
                  onClick={() => void downloadPdf()}
                  disabled={labels.length === 0 || busy !== null}
                  className={cn(btn, "border border-stone-200 bg-white text-stone-700 hover:border-stone-300")}
                >
                  {busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
                  {labels.length > 1 ? `All ${labels.length} (PDF)` : "Download PDF"}
                </button>
                <button
                  type="button"
                  onClick={() => setPrinting("labels")}
                  disabled={labels.length === 0 || busy !== null}
                  className={cn(btn, "bg-[#1f7a6c] text-white hover:bg-[#133f3e]")}
                >
                  <Printer className="size-4" />
                  Print{labels.length > 1 ? ` all ${labels.length}` : ""}
                </button>
              </div>
            </div>
          )
        }
      >
        <div className="space-y-4">
          <div className="inline-flex rounded-xl bg-stone-100 p-1" role="tablist">
            {(
              [
                ["labels", "Delivery labels"],
                ["seal", "Seal sticker"],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  "font-display rounded-lg px-3.5 py-2 text-xs font-bold",
                  tab === id ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900",
                )}
              >
                {text}
              </button>
            ))}
          </div>

          {sealTab ? (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <div style={{ width: 756 * 0.8, height: 227 * 0.8 }} className="overflow-hidden shadow-md">
                  <div
                    style={{
                      transform: "scale(0.8)",
                      transformOrigin: "top left",
                    }}
                  >
                    <SealSticker />
                  </div>
                </div>
              </div>
              <label className="block max-w-[220px]">
                <span className={labelCls}>Copies to print</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  className={input}
                  value={copies}
                  onChange={(e) => setCopies(Math.min(200, Math.max(1, Math.floor(Number(e.target.value) || 1))))}
                />
              </label>
              <p className="font-body text-xs text-stone-500">
                Stick it across the flap so the box can&apos;t be opened without breaking it. Its QR code opens useparcela.com.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {labels.map((l, i) => (
                  <span
                    key={l.key}
                    className={cn(
                      "font-display inline-flex items-center rounded-full text-xs font-bold ring-1",
                      i === active ? "bg-[#133f3e] text-white ring-[#133f3e]" : "bg-white text-stone-700 ring-stone-200",
                    )}
                  >
                    <button type="button" onClick={() => setActive(i)} className="py-1.5 pl-3 pr-1">
                      {l.name.trim() || "Blank label"}
                      {l.area.trim() ? ` · ${l.area.trim()}` : ""}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      aria-label={`Remove ${l.name || "label"}`}
                      className="rounded-full p-1.5 opacity-70 hover:opacity-100"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
                <select
                  value=""
                  onChange={(e) => {
                    const row = orders.find((o) => o.id === e.target.value);
                    if (row) add(labelFromOrder(row));
                  }}
                  className="font-display rounded-full border border-dashed border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700"
                  aria-label="Add an order"
                >
                  <option value="">+ Add an order…</option>
                  {addable.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.reference} · {o.customerName} · {o.dropoffArea}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => add(blankLabel())}
                  className="font-display inline-flex items-center gap-1 rounded-full border border-dashed border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700"
                >
                  <Plus className="size-3.5" /> Blank label
                </button>
              </div>

              {current ? (
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className={labelCls}>Area (big letters)</span>
                      <input className={input} value={current.area} onChange={(e) => update("area", e.target.value)} placeholder="e.g. Achimota" />
                    </label>
                    <label className="block">
                      <span className={labelCls}>City or region</span>
                      <input className={input} value={current.region} onChange={(e) => update("region", e.target.value)} placeholder="e.g. Accra" />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Customer name</span>
                      <input className={input} value={current.name} onChange={(e) => update("name", e.target.value)} />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Customer phone</span>
                      <input className={input} value={current.phone} onChange={(e) => update("phone", e.target.value)} inputMode="tel" />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className={labelCls}>Address and landmark</span>
                      <input
                        className={input}
                        value={current.address}
                        onChange={(e) => update("address", e.target.value)}
                        placeholder="House, street, near…"
                      />
                    </label>
                    <label className="block">
                      <span className={labelCls}>GhanaPost GPS</span>
                      <input
                        className={input}
                        value={current.gps}
                        onChange={(e) => update("gps", e.target.value.toUpperCase())}
                        placeholder="e.g. GA-123-4567"
                      />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Tracking no.</span>
                      <input
                        className={input}
                        value={current.tracking}
                        onChange={(e) => update("tracking", e.target.value.toUpperCase())}
                        placeholder="PD-XXXXXX"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className={labelCls}>Note for the rider</span>
                      <input
                        className={input}
                        value={current.note}
                        onChange={(e) => update("note", e.target.value)}
                        placeholder="e.g. Call on arrival"
                      />
                    </label>
                    <label className="block">
                      <span className={labelCls}>From</span>
                      <input className={input} value={current.from} onChange={(e) => update("from", e.target.value)} placeholder="Business name" />
                    </label>
                    <label className="block">
                      <span className={labelCls}>Date</span>
                      <input className={input} value={current.date} onChange={(e) => update("date", e.target.value)} />
                    </label>
                    <fieldset className="sm:col-span-2">
                      <legend className={labelCls}>Payment</legend>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ["paid", "Paid"],
                            ["pod", "Pay on delivery"],
                            ["blank", "Leave blank (tick by hand)"],
                          ] as const
                        ).map(([value, text]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => update("payment", value)}
                            aria-pressed={current.payment === value}
                            className={cn(
                              "font-display inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ring-1",
                              current.payment === value ? "bg-[#dcf3d9] text-[#133f3e] ring-[#1f7a6c]" : "bg-white text-stone-700 ring-stone-200",
                            )}
                          >
                            {current.payment === value && <Check className="size-3.5" />}
                            {text}
                          </button>
                        ))}
                      </div>
                      <p className="font-body mt-1.5 text-[11px] text-stone-500">The amount is never printed: the rider sees it in the app.</p>
                    </fieldset>
                  </div>
                  <div className="mx-auto lg:mx-0">
                    <div style={{ width: 384 * 0.8, height: 576 * 0.8 }} className="overflow-hidden rounded-[8px] shadow-md">
                      <div
                        style={{
                          transform: "scale(0.8)",
                          transformOrigin: "top left",
                        }}
                      >
                        <ShippingLabel data={current} />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center">
                  <p className="font-display text-sm font-bold text-stone-800">Add an order or a blank label to start.</p>
                  <p className="font-body mt-1 text-xs text-stone-500">Orders fill themselves in. You can change any detail before printing.</p>
                </div>
              )}
            </>
          )}
        </div>
      </PlatformModalShell>

      {mounted &&
        createPortal(
          <div id="label-print" ref={sheet} aria-hidden data-printing={printing ?? ""}>
            <style>{`
              #label-print { position: fixed; left: -10000px; top: 0; }
              @media print {
                @page { size: 4in 6in; margin: 0; }
                @page seal { size: 200mm 60mm; margin: 0; }
                #label-print .seal-page { page: seal; }
                #label-print[data-printing="labels"] .seal-page { display: none; }
                #label-print[data-printing="seal"] .label-page { display: none; }
                body > *:not(#label-print) { display: none !important; }
                #label-print { position: static; }
                #label-print .label-page + .label-page,
                #label-print .seal-page + .seal-page { break-before: page; page-break-before: always; }
                #label-print .label-page > div { border-radius: 0 !important; }
                #label-print * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              }
            `}</style>
            {labels.map((l) => (
              <div key={l.key} data-label={l.key} className="label-page">
                <ShippingLabel data={l} />
              </div>
            ))}
            {Array.from({ length: printing === "seal" ? copies : 1 }, (_, i) => (
              <div key={i} data-seal={i === 0 ? "" : undefined} className="seal-page">
                <SealSticker />
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
