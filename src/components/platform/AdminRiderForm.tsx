"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bike, Camera, Check, ChevronRight, Loader2, Pencil, RefreshCw, Send } from "lucide-react";
import { CITY_NAMES, cleanPlace, joinPlace, placesIn, splitPlace } from "@/lib/city-places";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { riderDocumentsApi, type DeliveryRiderRow, type RiderInput } from "@/lib/platform-api";
import { resizePhoto } from "@/lib/rider-card";
import { shrinkDocument } from "@/lib/rider-api";
import { showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

/** Same questions as the rider app, in the same order. */
type Fields = {
  firstName: string;
  lastName: string;
  phone: string;
  area: string;
  experience: string;
  bikeOwnership: string;
  dateOfBirth: string;
  ghanaCard: string;
  licenceNumber: string;
  licenceExpiry: string;
  bikePlate: string;
  bikeModel: string;
  insuranceExpiry: string;
  roadworthyExpiry: string;
  momoNetwork: string;
  momoNumber: string;
  guarantorName: string;
  guarantorPhone: string;
  guarantorRelation: string;
  notes: string;
};

export type RiderFormResult = {
  input: RiderInput;
  /** New or replaced photos, by document kind. */
  docs: Record<string, string>;
};

type StepId = "details" | "ghana-card" | "licence" | "bike" | "ppe" | "momo" | "guarantor" | "face";

const STEPS: { id: StepId; title: string; hint: string; fields: (keyof Fields)[]; docs: { kind: string; label: string }[] }[] = [
  { id: "details", title: "Basic details", hint: "Use the name on their Ghana Card.", fields: [], docs: [] },
  {
    id: "ghana-card",
    title: "Ghana Card",
    hint: "Number and a clear photo of each side.",
    fields: ["ghanaCard"],
    docs: [
      { kind: "ghana-card-front", label: "Front" },
      { kind: "ghana-card-back", label: "Back" },
    ],
  },
  {
    id: "licence",
    title: "Riding licence",
    hint: "DVLA licence covering motorbikes (Class A).",
    fields: ["licenceNumber", "licenceExpiry"],
    docs: [{ kind: "licence", label: "Licence" }],
  },
  {
    id: "bike",
    title: "Motorbike papers",
    hint: "Registration, insurance and roadworthy.",
    fields: ["bikePlate", "insuranceExpiry", "roadworthyExpiry"],
    docs: [
      { kind: "bike-registration", label: "Registration" },
      { kind: "insurance", label: "Insurance" },
      { kind: "roadworthy", label: "Roadworthy" },
    ],
  },
  { id: "ppe", title: "Helmet and vest", hint: "A photo of their helmet and reflective vest.", fields: [], docs: [{ kind: "ppe", label: "Helmet and vest" }] },
  { id: "momo", title: "MoMo number", hint: "Registered in the rider's own name. Earnings go here.", fields: ["momoNetwork", "momoNumber"], docs: [] },
  {
    id: "guarantor",
    title: "Guarantor",
    hint: "Someone who vouches for them and is liable for cash not handed in.",
    fields: ["guarantorName", "guarantorPhone", "guarantorRelation"],
    docs: [
      { kind: "guarantor-card", label: "Guarantor's Ghana Card" },
      { kind: "guarantor-form", label: "Signed guarantor form" },
    ],
  },
  { id: "face", title: "Face photo", hint: "Like a passport photo. It goes on their ID card.", fields: [], docs: [{ kind: "selfie", label: "Face photo" }] },
];

const EXPERIENCE = [
  { value: "1-2", label: "1 to 2 years" },
  { value: "3-5", label: "3 to 5 years" },
  { value: "5+", label: "More than 5 years" },
];
const OWNERSHIP = [
  { value: "own", label: "Yes, it's theirs" },
  { value: "owner", label: "They ride it for the owner" },
];
const RELATIONS = ["Parent", "Brother or sister", "Spouse", "Uncle or aunt", "Friend", "Employer", "Other"];

const PHONE = /^[+0-9 ]{9,16}$/;
const GHANA_CARD = /^GHA-?\d{9}-?\d$/i;

function toFields(r?: DeliveryRiderRow): Fields {
  const [first, ...rest] = (r?.name ?? "").trim().split(/\s+/);
  return {
    firstName: first ?? "",
    lastName: rest.join(" "),
    phone: r?.phone ?? "",
    area: r?.area ?? joinPlace(CITY_NAMES[0]!, ""),
    experience: r?.experience ?? "",
    bikeOwnership: r?.bikeOwnership ?? "",
    dateOfBirth: r?.dateOfBirth ?? "",
    ghanaCard: r?.ghanaCard ?? "",
    licenceNumber: r?.licenceNumber ?? "",
    licenceExpiry: r?.licenceExpiry ?? "",
    bikePlate: r?.bikePlate ?? "",
    bikeModel: r?.bikeModel ?? "",
    insuranceExpiry: r?.insuranceExpiry ?? "",
    roadworthyExpiry: r?.roadworthyExpiry ?? "",
    momoNetwork: r?.momoNetwork ?? "",
    momoNumber: r?.momoNumber ?? "",
    guarantorName: r?.guarantorName ?? "",
    guarantorPhone: r?.guarantorPhone ?? "",
    guarantorRelation: r?.guarantorRelation ?? "",
    notes: r?.notes ?? "",
  };
}

const field =
  "font-body h-12 w-full rounded-xl border border-stone-200 bg-white px-3 text-base text-stone-900 sm:h-11 sm:text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10";
const labelCls = "font-display mb-1.5 block text-xs font-bold text-stone-600";

function Box({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

function PhotoTile({
  label,
  image,
  busy,
  onPick,
}: {
  label: string;
  image: string | null;
  busy: boolean;
  onPick: (file: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className={cn(
          "group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border text-stone-500 transition",
          image ? "border-emerald-300 bg-stone-100" : "border-dashed border-stone-300 bg-stone-50 hover:border-emerald-400 hover:bg-emerald-50/40",
        )}
      >
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt={label} className="size-full object-cover" />
            <span className="font-display absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100">
              <RefreshCw className="size-3" /> Replace
            </span>
            <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-600 p-0.5 text-white">
              <Check className="size-3" />
            </span>
          </>
        ) : busy ? (
          <Loader2 className="size-5 animate-spin" />
        ) : (
          <span className="flex flex-col items-center gap-1">
            <Camera className="size-5" />
            <span className="font-display text-[11px] font-bold">Add photo</span>
          </span>
        )}
      </button>
      <p className="font-body mt-1 truncate text-[11px] text-stone-600">{label}</p>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/**
 * Add or edit a rider with the same steps as the rider app. Anything left out, the
 * rider finishes in the app after their first log-in; then the team approves them.
 */
export function RiderFormModal({
  rider,
  onClose,
  onSubmit,
}: {
  rider?: DeliveryRiderRow;
  onClose: () => void;
  onSubmit: (result: RiderFormResult) => Promise<void>;
}) {
  const [f, setF] = useState<Fields>(() => toFields(rider));
  const [existing, setExisting] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [busyKind, setBusyKind] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [at, setAt] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const set = (k: keyof Fields, v: string) => setF((p) => ({ ...p, [k]: v }));
  const home = splitPlace(f.area);

  useEffect(() => {
    if (!rider || rider.id.startsWith("s-")) return;
    let alive = true;
    riderDocumentsApi(rider.id)
      .then((list) => alive && setExisting(Object.fromEntries(list.map((d) => [d.kind, d.image]))))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [rider]);

  const imageOf = (kind: string) => docs[kind] ?? existing[kind] ?? null;
  const stepDone = (s: (typeof STEPS)[number]) =>
    s.id === "details"
      ? Boolean(f.firstName.trim() && f.lastName.trim() && f.phone.trim() && splitPlace(f.area).place.trim())
      : s.fields.every((k) => f[k].trim()) && s.docs.every((d) => imageOf(d.kind));
  const doneCount = STEPS.filter(stepDone).length;

  async function pick(kind: string, file: File) {
    setBusyKind(kind);
    try {
      const image = kind === "selfie" ? await resizePhoto(file) : await shrinkDocument(file);
      setDocs((p) => ({ ...p, [kind]: image }));
    } catch (err) {
      await showValidationAlert({ title: "Photo not added", text: err instanceof Error ? err.message : "Try another photo." });
    } finally {
      setBusyKind(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Enter in a field moves to the next step; only the last page saves.
    if (at < STEPS.length) {
      void next();
      return;
    }
    const problem =
      f.firstName.trim().length < 2 || f.lastName.trim().length < 1
        ? "Add the rider's first and last name, as on their Ghana Card."
        : !PHONE.test(f.phone.trim())
          ? "Add a phone number like 024 123 4567. They log in with it."
          : f.ghanaCard.trim() && !GHANA_CARD.test(f.ghanaCard.replace(/\s/g, ""))
            ? "Check the Ghana Card number. It looks like GHA-123456789-0."
            : f.momoNumber.trim() && !PHONE.test(f.momoNumber.trim())
              ? "Check the MoMo number."
              : f.guarantorPhone.trim() && !PHONE.test(f.guarantorPhone.trim())
                ? "Check the guarantor's phone number."
                : null;
    if (problem) {
      await showValidationAlert({ title: "Check the form", text: problem });
      return;
    }
    const { firstName, lastName, ...rest } = f;
    const input: Record<string, string | undefined> = { name: `${firstName.trim()} ${lastName.trim()}` };
    for (const [k, v] of Object.entries(rest)) {
      const t = v.trim();
      input[k] = t === "" ? (rider ? "" : undefined) : t;
    }
    input.area = cleanPlace(f.area);
    setSaving(true);
    try {
      await onSubmit({ input: input as unknown as RiderInput, docs });
    } finally {
      setSaving(false);
    }
  }

  const last = STEPS.length; // the final "Check and send" page
  const step = at < last ? STEPS[at] : null;

  async function next() {
    if (at === 0) {
      const problem =
        f.firstName.trim().length < 2 || f.lastName.trim().length < 1
          ? "Add the rider's first and last name, as on their Ghana Card."
          : !PHONE.test(f.phone.trim())
            ? "Add a phone number like 024 123 4567. They log in with it."
            : !splitPlace(f.area).place.trim()
              ? "Choose the city and town they live in."
              : null;
      if (problem) {
        await showValidationAlert({ title: "Check the details", text: problem });
        return;
      }
    }
    setAt((i) => Math.min(last, i + 1));
    body.current?.scrollIntoView({ block: "start" });
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={rider ? `Rider ${rider.code}` : "Riders"}
      title={rider ? `Edit ${rider.name}` : "Onboard a rider"}
      subtitle={rider ? "Change what you need, then save." : "Fill in what you collected. They finish the rest in the app."}
      maxWidthClass="max-w-xl"
      leading={
        <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
          <Bike className="size-5" />
        </span>
      }
      headerExtra={
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-sm font-bold text-stone-900">{step ? step.title : "Check and send"}</p>
            <p className="font-body shrink-0 text-xs text-stone-500">
              Step {at + 1} of {last + 1}
            </p>
          </div>
          <div className="mt-2.5 flex gap-1">
            {[...STEPS, null].map((s, i) => (
              <button
                key={s?.id ?? "review"}
                type="button"
                aria-label={s ? s.title : "Check and send"}
                onClick={() => (i === 0 || f.firstName.trim()) && setAt(i)}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors",
                  i === at ? "bg-emerald-600" : s && stepDone(s) ? "bg-emerald-300" : i < at ? "bg-stone-300" : "bg-stone-200",
                )}
              />
            ))}
          </div>
        </div>
      }
      footer={
        <div className="flex items-center gap-2">
          {at > 0 ? (
            <button
              type="button"
              onClick={() => setAt((i) => Math.max(0, i - 1))}
              className="font-display inline-flex h-12 items-center gap-1.5 rounded-xl border border-stone-200 px-4 text-sm font-bold text-stone-700"
            >
              <ArrowLeft className="size-4" /> Back
            </button>
          ) : (
            <button type="button" onClick={onClose} className="font-display h-12 rounded-xl border border-stone-200 px-4 text-sm font-bold text-stone-700">
              Cancel
            </button>
          )}
          {at < last ? (
            <button
              type="button"
              onClick={() => void next()}
              disabled={busyKind !== null}
              className="font-display ml-auto inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white disabled:opacity-60 sm:flex-none"
            >
              {at > 0 && step && !stepDone(step) ? "Skip for now" : "Next"} <ArrowRight className="size-4" />
            </button>
          ) : (
            <button
              type="submit"
              form="rider-form"
              disabled={saving || busyKind !== null}
              className="font-display ml-auto inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#12324a] px-5 text-sm font-bold text-white disabled:opacity-60 sm:flex-none"
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : rider ? <Pencil className="size-4" /> : <Send className="size-4" />}
              {saving ? "Saving…" : rider ? "Save changes" : "Add rider and text login"}
            </button>
          )}
        </div>
      }
    >
      <form id="rider-form" onSubmit={(e) => void submit(e)}>
        <div ref={body} />
        {step && <p className="font-body mb-4 text-sm text-stone-600">{step.hint}</p>}

        {step?.id === "details" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Box label="First name *">
              <input className={field} value={f.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="off" autoFocus />
            </Box>
            <Box label="Last name *">
              <input className={field} value={f.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="off" />
            </Box>
            <Box label="Phone number *">
              <input className={field} value={f.phone} onChange={(e) => set("phone", e.target.value)} type="tel" inputMode="tel" placeholder="024 123 4567" />
            </Box>
            <Box label="City they live in *">
              <select className={field} value={home.city} onChange={(e) => set("area", joinPlace(e.target.value, ""))}>
                {CITY_NAMES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Box>
            <Box label="Town *">
              <select className={field} value={home.place} onChange={(e) => set("area", joinPlace(home.city, e.target.value))}>
                <option value="">Choose a town</option>
                {placesIn(home.city).map((p) => (
                  <option key={p}>{p}</option>
                ))}
                {home.place && !placesIn(home.city).includes(home.place) && <option>{home.place}</option>}
              </select>
            </Box>
            <Box label="Riding experience">
              <select className={field} value={f.experience} onChange={(e) => set("experience", e.target.value)}>
                <option value="">Choose</option>
                {EXPERIENCE.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Box>
            <Box label="Do they have a motorbike?">
              <select className={field} value={f.bikeOwnership} onChange={(e) => set("bikeOwnership", e.target.value)}>
                <option value="">Choose</option>
                {OWNERSHIP.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Box>
            <Box label="Date of birth">
              <input className={field} type="date" value={f.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} />
            </Box>
          </div>
        )}

        {step?.id === "ghana-card" && (
          <Box label="Ghana Card number" className="mb-4">
            <input className={field} value={f.ghanaCard} onChange={(e) => set("ghanaCard", e.target.value.toUpperCase())} placeholder="GHA-123456789-0" />
          </Box>
        )}
        {step?.id === "licence" && (
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Box label="Licence number">
              <input className={field} value={f.licenceNumber} onChange={(e) => set("licenceNumber", e.target.value.toUpperCase())} />
            </Box>
            <Box label="Expiry date">
              <input className={field} type="date" value={f.licenceExpiry} onChange={(e) => set("licenceExpiry", e.target.value)} />
            </Box>
          </div>
        )}
        {step?.id === "bike" && (
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Box label="Number plate">
              <input className={field} value={f.bikePlate} onChange={(e) => set("bikePlate", e.target.value.toUpperCase())} placeholder="WR 1234-23" />
            </Box>
            <Box label="Make and model (optional)">
              <input className={field} value={f.bikeModel} onChange={(e) => set("bikeModel", e.target.value)} placeholder="e.g. Honda Ace 125" />
            </Box>
            <Box label="Insurance expires">
              <input className={field} type="date" value={f.insuranceExpiry} onChange={(e) => set("insuranceExpiry", e.target.value)} />
            </Box>
            <Box label="Roadworthy expires">
              <input className={field} type="date" value={f.roadworthyExpiry} onChange={(e) => set("roadworthyExpiry", e.target.value)} />
            </Box>
          </div>
        )}
        {step?.id === "momo" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Box label="Network">
              <select className={field} value={f.momoNetwork} onChange={(e) => set("momoNetwork", e.target.value)}>
                <option value="">Choose</option>
                <option value="MTN">MTN MoMo</option>
                <option value="Telecel">Telecel Cash</option>
                <option value="AT">AT Money</option>
              </select>
            </Box>
            <Box label="MoMo number">
              <input className={field} value={f.momoNumber} onChange={(e) => set("momoNumber", e.target.value)} type="tel" inputMode="tel" placeholder="024 123 4567" />
            </Box>
          </div>
        )}
        {step?.id === "guarantor" && (
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Box label="Full name">
              <input className={field} value={f.guarantorName} onChange={(e) => set("guarantorName", e.target.value)} />
            </Box>
            <Box label="Phone number">
              <input className={field} value={f.guarantorPhone} onChange={(e) => set("guarantorPhone", e.target.value)} type="tel" inputMode="tel" />
            </Box>
            <Box label="Relationship" className="sm:col-span-2">
              <select className={field} value={f.guarantorRelation} onChange={(e) => set("guarantorRelation", e.target.value)}>
                <option value="">Choose</option>
                {RELATIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Box>
          </div>
        )}

        {step && step.docs.length > 0 && (
          <div className={cn("grid gap-3", step.docs.length === 1 ? "grid-cols-1 sm:max-w-[60%]" : "grid-cols-2")}>
            {step.docs.map((d) => (
              <PhotoTile key={d.kind} label={d.label} image={imageOf(d.kind)} busy={busyKind === d.kind} onPick={(file) => void pick(d.kind, file)} />
            ))}
          </div>
        )}

        {!step && (
          <div className="space-y-4">
            <p className="font-body text-sm text-stone-600">
              <b className="font-display text-stone-900">
                {doneCount} of {STEPS.length}
              </b>{" "}
              steps done. Anything missing, the rider adds in the app after logging in.
            </p>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">
              {STEPS.map((s, i) => {
                const done = stepDone(s);
                return (
                  <li key={s.id}>
                    <button type="button" onClick={() => setAt(i)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50">
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          done ? "bg-emerald-600 text-white" : "bg-stone-100 text-stone-500",
                        )}
                      >
                        {done ? <Check className="size-3.5" /> : i + 1}
                      </span>
                      <span className="font-display flex-1 text-sm font-bold text-stone-900">{s.title}</span>
                      <span className={cn("font-body text-xs", done ? "text-emerald-700" : "text-amber-700")}>{done ? "Done" : "Rider adds it"}</span>
                      <ChevronRight className="size-4 text-stone-400" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <Box label="Notes for the team (optional)">
              <textarea className={cn(field, "h-auto resize-y py-2")} rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
            </Box>
          </div>
        )}
      </form>
    </PlatformModalShell>
  );
}
