"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { DeliveryRiderRow } from "@/lib/platform-api";
import { PARCELA_SUPPORT_PHONE, riderQrDataUrl } from "@/lib/rider-card";
import { cn } from "@/lib/utils";

/*
 * Rider ID badge, credit-card size worn upright (CR80, 54 × 85.6 mm), in the
 * website's greens with no gradients. Laid out at 204 × 324 CSS px, which
 * prints at exactly 54 × 85.6 mm at 100% scale. On screen it is enlarged
 * with `zoom`.
 */

const INK = "#133f3e"; // website dark green
const LEAF = "#88e07b"; // website light green
const MINT = "#dcf3d9";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function RiderAvatar({ rider, className }: { rider: Pick<DeliveryRiderRow, "name" | "photo">; className?: string }) {
  return rider.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={rider.photo} alt={rider.name} className={cn("shrink-0 object-cover", className)} />
  ) : (
    <span
      className={cn("font-display flex shrink-0 items-center justify-center bg-[#e3efe9] font-bold text-[#1f7a6c]", className)}
      aria-hidden
    >
      {initials(rider.name)}
    </span>
  );
}

function useQr(code: string) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void riderQrDataUrl(code, window.location.origin).then((url) => live && setQr(url));
    return () => {
      live = false;
    };
  }, [code]);
  return qr;
}

function siteHost() {
  return typeof window === "undefined" ? "useparcela.com" : window.location.host.replace(/^www\./, "");
}

const cardBase =
  "rider-card relative flex h-[324px] w-[204px] shrink-0 flex-col items-center overflow-hidden rounded-[12px] shadow-[0_8px_28px_rgba(19,63,62,0.22)]";

/** Slot marking where to punch the hole for the lanyard clip. */
function LanyardSlot({ dark }: { dark: boolean }) {
  return (
    <span
      className="mt-[10px] h-[7px] w-[38px] shrink-0 rounded-full"
      style={{ background: dark ? "rgba(255,255,255,0.18)" : "rgba(19,63,62,0.14)" }}
      aria-hidden
    />
  );
}

function Wordmark({ light }: { light: boolean }) {
  return (
    <span className="flex items-center gap-1">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="relative size-[22px] overflow-hidden" aria-hidden>
        <img src="/logo.png" alt="" className="absolute left-1/2 top-1/2 h-[42px] w-[63px] max-w-none -translate-x-1/2 -translate-y-1/2" />
      </span>
      <span className="font-display text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: light ? "#fff" : INK }}>
        Parcela
      </span>
    </span>
  );
}

export function RiderCardFront({ rider }: { rider: DeliveryRiderRow }) {
  const qr = useQr(rider.code);
  return (
    <div className={cardBase} style={{ background: INK }}>
      <LanyardSlot dark />
      <div className="mt-[12px] h-[150px] w-[172px] overflow-hidden rounded-[16px]" style={{ background: LEAF }}>
        {rider.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={rider.photo} alt={rider.name} className="size-full object-cover" />
        ) : (
          <span className="font-display flex size-full items-center justify-center text-[44px] font-bold" style={{ color: INK }}>
            {initials(rider.name)}
          </span>
        )}
      </div>
      <div className="mt-[10px] w-[172px]">
        <p className="font-display line-clamp-2 text-[17px] font-bold leading-[1.1] text-white">{rider.name}</p>
        <p className="font-display mt-[3px] text-[10px] font-bold" style={{ color: LEAF }}>
          Delivery rider
        </p>
        <p className="font-body mt-[2px] text-[8.5px] text-white/65">
          {rider.code} · {rider.area}
        </p>
      </div>
      <div className="absolute inset-x-[16px] bottom-[12px] flex items-end justify-between">
        <span className="rounded-[5px] bg-white p-[3px]">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={`QR code to check rider ${rider.code}`} className="size-[40px]" />
          ) : (
            <span className="block size-[40px]" />
          )}
        </span>
        <Wordmark light />
      </div>
    </div>
  );
}

export function RiderCardBack({ rider }: { rider: DeliveryRiderRow }) {
  const steps = [
    <>
      Hand over a parcel only when the rider gives the <b>4-digit pickup code</b> from your SMS.
    </>,
    <>
      Check this rider: scan the QR code on the front, or visit <b>{siteHost()}/r</b> and enter <b>{rider.code}</b>.
    </>,
    <>
      Questions? Call or WhatsApp <b className="whitespace-nowrap">{PARCELA_SUPPORT_PHONE}</b>
    </>,
  ];
  return (
    <div className={cardBase} style={{ background: MINT }}>
      <LanyardSlot dark={false} />
      <div className="mt-[14px] w-[172px]">
        <Wordmark light={false} />
        <p className="font-display mt-[10px] text-[13px] font-bold leading-tight" style={{ color: INK }}>
          This rider delivers for Parcela
        </p>
        <ol className="mt-[10px] space-y-[8px]">
          {steps.map((step, i) => (
            <li key={i} className="font-body flex gap-[6px] text-[8.5px] leading-[1.4]" style={{ color: INK }}>
              <span
                className="font-display flex size-[13px] shrink-0 items-center justify-center rounded-full text-[7.5px] font-bold text-white"
                style={{ background: INK }}
              >
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-[16px] pb-[12px] pt-[9px]" style={{ background: INK }}>
        <p className="font-body text-[7.5px] leading-snug text-white/75">
          Independent rider on their own motorbike{rider.bikePlate ? ` (${rider.bikePlate})` : ""}. If found, please
          return this card to Parcela.
        </p>
        <p className="font-display mt-[3px] text-[8px] font-bold" style={{ color: LEAF }}>
          {rider.code} · Issued {new Date().toLocaleDateString("en-GH", { month: "short", year: "numeric" })}
        </p>
      </div>
    </div>
  );
}

/**
 * Print-only sheet with front and back of each rider's card, side by side
 * with cut lines. Rendered at the end of <body> so everything else can be
 * hidden while printing.
 */
export function RiderCardPrintSheet({ riders }: { riders: DeliveryRiderRow[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || riders.length === 0) return null;
  return createPortal(
    <div id="rider-print">
      <style>{`
        #rider-print { display: none; }
        @media print {
          @page { size: A4 portrait; margin: 12mm; }
          body > *:not(#rider-print) { display: none !important; }
          #rider-print { display: block; }
          #rider-print .rider-card { box-shadow: none; zoom: 1 !important; }
          #rider-print * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <p className="font-body mb-3 text-[9pt] text-stone-500">
        Parcela rider ID cards. Print at 100% scale (actual size). Cut along the dashed lines, then glue or laminate
        front to back.
      </p>
      {riders.map((r) => (
        <div key={r.id} className="mb-[6mm] mr-[10mm] inline-flex gap-[6mm] break-inside-avoid align-top">
          <div className="rounded-[13px] outline-dashed outline-1 outline-offset-2 outline-stone-300">
            <RiderCardFront rider={r} />
          </div>
          <div className="rounded-[13px] outline-dashed outline-1 outline-offset-2 outline-stone-300">
            <RiderCardBack rider={r} />
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}
