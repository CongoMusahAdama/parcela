"use client";

import { useEffect, useState } from "react";
import { Check, Circle, Loader2, X } from "lucide-react";
import { riderDocumentsApi, type DeliveryRiderRow, type RiderDocument } from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { BIKE_PHOTOS } from "@/lib/bike-photos";
import { cn } from "@/lib/utils";

const STEPS: { id: string; label: string }[] = [
  { id: "details", label: "Basic details" },
  { id: "ghana-card", label: "Ghana Card" },
  { id: "licence", label: "Riding licence" },
  { id: "bike", label: "Motorbike" },
  { id: "momo", label: "MoMo number" },
  { id: "guarantor", label: "Guarantor" },
  { id: "face", label: "Face photo" },
];

const DOC_LABEL: Record<string, string> = {
  selfie: "Face photo",
  "ghana-card-front": "Ghana Card (front)",
  "ghana-card-back": "Ghana Card (back)",
  licence: "Riding licence",
  "bike-registration": "Bike registration",
  insurance: "Insurance",
  roadworthy: "Roadworthy",
  ...Object.fromEntries(BIKE_PHOTOS.map((p) => [p.kind, `Motorbike (${p.label.toLowerCase()})`])),
  ppe: "Helmet and vest",
  "guarantor-card": "Guarantor's Ghana Card",
  "guarantor-form": "Guarantor's agreement",
  police: "Police clearance",
};
const DOC_ORDER = Object.keys(DOC_LABEL);

const EXPERIENCE: Record<string, string> = { "1-2": "1 to 2 years", "3-5": "3 to 5 years", "5+": "More than 5 years" };
const OWNERSHIP: Record<string, string> = { own: "Owns the motorbike", owner: "Rides for the owner" };

function day(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function expiry(iso: string | null | undefined) {
  const text = day(iso);
  if (!text || !iso) return null;
  const days = Math.ceil((new Date(`${iso.slice(0, 10)}T12:00:00`).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return `${text} · expired`;
  if (days <= 30) return `${text} · ${days} days left`;
  return text;
}

/** Everything a rider sent in the app: steps, details and document photos. */
export function RiderApplication({ rider }: { rider: DeliveryRiderRow }) {
  const [docs, setDocs] = useState<RiderDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<RiderDocument | null>(null);

  useEffect(() => {
    let alive = true;
    setDocs(null);
    setFailed(false);
    riderDocumentsApi(rider.id)
      .then((d) => alive && setDocs(d.sort((a, b) => DOC_ORDER.indexOf(a.kind) - DOC_ORDER.indexOf(b.kind))))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [rider.id]);

  const done = new Set(rider.steps ?? []);
  const details: [string, string | null][] = [
    ["Riding experience", rider.experience ? (EXPERIENCE[rider.experience] ?? rider.experience) : null],
    ["Motorbike", rider.bikeOwnership ? (OWNERSHIP[rider.bikeOwnership] ?? rider.bikeOwnership) : null],
    ["Date of birth", day(rider.dateOfBirth)],
    ["Licence number", rider.licenceNumber ?? null],
    ["Licence expires", expiry(rider.licenceExpiry)],
    ["Insurance expires", expiry(rider.insuranceExpiry)],
    ["Roadworthy expires", expiry(rider.roadworthyExpiry)],
    ["MoMo", [rider.momoNetwork, rider.momoNumber].filter(Boolean).join(" · ") || null],
    [
      "Guarantor",
      [rider.guarantorName, rider.guarantorRelation, rider.guarantorPhone].filter(Boolean).join(" · ") || null,
    ],
    ["Sent for review", rider.submittedAt ? formatPlatformWhen(rider.submittedAt) : null],
    ["Police clearance due", rider.policeDueAt ? day(rider.policeDueAt) : null],
  ];

  return (
    <section className="space-y-3">
      <div>
        <p className="font-display mb-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">
          Application · {done.size} of {STEPS.length} steps
        </p>
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {STEPS.map((s) => {
            const ok = done.has(s.id);
            return (
              <li
                key={s.id}
                className={cn(
                  "font-body flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px]",
                  ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-stone-200 bg-white text-stone-400",
                )}
              >
                {ok ? <Check className="size-3.5 shrink-0" /> : <Circle className="size-3.5 shrink-0" />}
                {s.label}
              </li>
            );
          })}
        </ul>
      </div>

      <dl className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
        {details.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-3 px-3 py-2">
            <dt className="font-body text-xs text-stone-500">{k}</dt>
            <dd
              className={cn(
                "font-display text-right text-xs font-bold",
                !v ? "text-stone-300" : /expired/.test(v) ? "text-rose-700" : /days left/.test(v) ? "text-amber-700" : "text-stone-900",
              )}
            >
              {v ?? "Not given"}
            </dd>
          </div>
        ))}
      </dl>

      <div>
        <p className="font-display mb-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">Photos</p>
        {failed ? (
          <p className="font-body text-xs text-rose-700">Could not load the photos. Close and open again.</p>
        ) : docs === null ? (
          <p className="font-body flex items-center gap-2 text-xs text-stone-500">
            <Loader2 className="size-3.5 animate-spin" /> Loading photos…
          </p>
        ) : docs.length === 0 ? (
          <p className="font-body text-xs text-stone-400">No photos uploaded yet.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {docs.map((d) => (
              <li key={d.kind}>
                <button
                  type="button"
                  onClick={() => setOpen(d)}
                  className="group block w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-100 text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.image} alt={DOC_LABEL[d.kind] ?? d.kind} className="aspect-[4/3] w-full object-cover group-hover:opacity-90" />
                  <span className="font-body block truncate bg-white px-2 py-1 text-[10px] text-stone-600">{DOC_LABEL[d.kind] ?? d.kind}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4" onClick={() => setOpen(null)}>
          <div className="relative max-h-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.image} alt={DOC_LABEL[open.kind] ?? open.kind} className="max-h-[85vh] w-auto rounded-xl" />
            <p className="font-display mt-2 text-center text-sm font-bold text-white">{DOC_LABEL[open.kind] ?? open.kind}</p>
            <button
              type="button"
              onClick={() => setOpen(null)}
              aria-label="Close photo"
              className="absolute -right-2 -top-2 rounded-full bg-white p-1.5 text-stone-800 shadow"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
