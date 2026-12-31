"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Check, CheckCircle2, Copy, Loader2, Lock, MessageCircle, RotateCcw, ScanFace } from "lucide-react";
import { CAMERA_HELP, CameraView, useFrontCamera } from "@/components/ride/face-camera";
import { PrivacyNote } from "@/components/ride/Onboarding";
import { AREAS } from "@/components/home/PricingSection";
import { BigButton, Field, Screen } from "@/components/ride/ui";
import { riderApi, shrinkDocument, type RiderMe } from "@/lib/rider-api";
import { resizePhoto } from "@/lib/rider-card";
import { choosePhoto } from "@/components/ride/confirm";
import { BIKE_PHOTOS, bikePhotosDay, missingBikePhotos } from "@/lib/bike-photos";
import { cn } from "@/lib/utils";
import { askGuarantorLink, guarantorMessage } from "@/lib/guarantor-message";
import { WHATSAPP_DISPLAY } from "@/lib/landing-contact";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Takes a photo with the phone camera and uploads it straight away. */
function LivePhoto({
  kind,
  label,
  hint,
  uploaded,
  onUploaded,
  compact,
}: {
  kind: string;
  label: string;
  hint?: string;
  uploaded: boolean;
  onUploaded: (kind: string) => void;
  compact?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const done = uploaded || Boolean(preview);

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setProblem("");
    try {
      const image = await shrinkDocument(file);
      await riderApi.uploadDocument(kind, image);
      setPreview(image);
      onUploaded(kind);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={async () => pick((await choosePhoto({ title: label, camera: "environment" })) ?? undefined)}
        disabled={busy}
        className={cn(
          "relative flex aspect-[1.58] w-full flex-col items-center justify-center gap-1.5 overflow-hidden text-center",
          compact ? "rounded-2xl" : "rounded-3xl",
          done ? "bg-r-card2" : "border-2 border-dashed border-white/20 bg-r-card text-r-fg/60",
        )}
      >
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className={cn("absolute inset-0 size-full object-cover", compact ? "opacity-80" : "opacity-45")} />
        )}
        <span className="relative flex flex-col items-center gap-1.5">
          {busy ? (
            <Loader2 className="size-8 animate-spin text-leaf" />
          ) : done ? (
            <CheckCircle2 className="size-8 text-leaf" />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-full bg-leaf/15 text-leaf">
              <Camera className="size-6" />
            </span>
          )}
          <span className="font-display font-bold text-r-fg">{label}</span>
          {busy ? (
            <span className="text-sm text-r-fg/70">Uploading…</span>
          ) : done ? (
            <span className="flex items-center gap-1 text-sm text-r-fg/75">
              <RotateCcw className="size-3.5" /> Tap to retake
            </span>
          ) : (
            hint && <span className="px-6 text-sm">{hint}</span>
          )}
        </span>
      </button>
      {problem && <p className="mt-2 text-[14px] text-rose-300">{problem}</p>}
    </div>
  );
}

const BIKE_PHOTO_HINT = "Use good light and show the whole motorbike. The number plate must be easy to read in the back photo.";

/** Motorbike photos for riders who already joined. Each one is saved as soon as it is taken. */
export function BikePhotosPanel({ me, onMe }: { me: RiderMe; onMe: (m: RiderMe) => void }) {
  const missing = missingBikePhotos(me.documents);
  const late = Boolean(me.bikePhotosDueAt && new Date(me.bikePhotosDueAt) < new Date());
  return (
    <div className="mt-4">
      {missing.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl bg-leaf/10 p-3 text-[15px] font-semibold text-leaf">
          <CheckCircle2 className="size-5 shrink-0" /> All 4 photos are in. Thank you!
        </p>
      ) : (
        <p className="rounded-2xl bg-amber-400/10 p-3 text-[15px] text-amber-100">
          {missing.length} photo{missing.length === 1 ? "" : "s"} left to add
          {me.bikePhotosDueAt ? (late ? `. They were due on ${bikePhotosDay(me.bikePhotosDueAt)}.` : `. Add ${missing.length === 1 ? "it" : "them"} by ${bikePhotosDay(me.bikePhotosDueAt)}.`) : "."}
        </p>
      )}
      <p className="my-4 text-[14px] leading-relaxed text-r-fg/65">{BIKE_PHOTO_HINT}</p>
      <div className="grid grid-cols-2 gap-3">
        {BIKE_PHOTOS.map((p) => (
          <LivePhoto
            key={p.kind}
            kind={p.kind}
            label={p.label}
            compact
            uploaded={me.documents.includes(p.kind)}
            onUploaded={() => void riderApi.me().then(onMe).catch(() => undefined)}
          />
        ))}
      </div>
    </div>
  );
}

function Pick({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-r-fg/80">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "min-h-12 rounded-2xl px-4 text-[15px] font-semibold ring-1",
              value === o.value ? "bg-leaf text-r-onleaf ring-leaf" : "bg-r-card text-r-fg ring-white/15",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const INTRO: Record<string, string> = {
  details: "Check your details. Add your date of birth as it is on your Ghana Card.",
  "ghana-card": "Your card number and a photo of each side.",
  licence: "Your DVLA licence must cover motorbikes (Class A).",
  bike: "We need the papers and 4 photos of the motorbike you will deliver with.",
  momo: "Your earnings are paid only to this number, and it must be registered in your own name.",
  guarantor: "Someone who knows you well and agrees to vouch for you. We will call them.",
};

const TITLE: Record<string, string> = {
  details: "Your details",
  "ghana-card": "Ghana Card",
  licence: "Riding licence",
  bike: "Motorbike",
  momo: "MoMo number",
  guarantor: "Guarantor",
};

const GUARANTOR_FIELDS = ["guarantorName", "guarantorPhone", "guarantorRelation"];
const draftKey = (id: string) => `parcela-guarantor-draft:${id}`;

/** Phones may restart the app while the rider is in WhatsApp: what they typed is kept. */
function keepDraft(id: string, v: Record<string, string>) {
  try {
    window.localStorage.setItem(draftKey(id), JSON.stringify(Object.fromEntries(GUARANTOR_FIELDS.map((k) => [k, v[k] ?? ""]))));
  } catch {
    // Private mode: they may have to type it again.
  }
}

function readDraft(id: string): Record<string, string> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(draftKey(id)) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(GUARANTOR_FIELDS.filter((k) => saved[k]).map((k) => [k, String(saved[k])]));
  } catch {
    return {};
  }
}

/** Sends the agreement to the guarantor on WhatsApp, or copies it. */
function GuarantorAsk({ me, name, phone, onSend }: { me: RiderMe; name: string; phone: string; onSend: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(guarantorMessage(me.name));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.alert("Couldn't copy. Press and hold the message to copy it.");
    }
  }
  return (
    <div className="space-y-2">
      <a
        href={askGuarantorLink(me.name, name, phone)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onSend}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-leaf text-[15px] font-semibold text-r-onleaf"
      >
        <MessageCircle className="size-5" /> Send to my guarantor
      </a>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-r-card text-[15px] font-semibold ring-1 ring-white/15"
      >
        {copied ? <Check className="size-4 text-leaf" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy the message"}
      </button>
    </div>
  );
}

/** One application step, saved to Parcela. */
export function LiveStepForm({
  step,
  me,
  onSaved,
  onBack,
}: {
  step: string;
  me: RiderMe;
  onSaved: (me: RiderMe) => void;
  onBack: () => void;
}) {
  const [v, setV] = useState<Record<string, string>>(() => ({
    dateOfBirth: me.dateOfBirth ?? "",
    area: me.area ?? "",
    ghanaCard: me.ghanaCard ?? "",
    licenceNumber: me.licenceNumber ?? "",
    licenceExpiry: me.licenceExpiry ?? "",
    bikePlate: me.bikePlate ?? "",
    bikeModel: me.bikeModel ?? "",
    insuranceExpiry: me.insuranceExpiry ?? "",
    roadworthyExpiry: me.roadworthyExpiry ?? "",
    momoNetwork: me.momoNetwork ?? "MTN",
    momoNumber: me.momoNumber ?? me.phone,
    guarantorName: me.guarantorName ?? "",
    guarantorPhone: me.guarantorPhone ?? "",
    guarantorRelation: me.guarantorRelation ?? "",
    ...(step === "guarantor" ? readDraft(me.id) : {}),
  }));
  const [docs, setDocs] = useState<string[]>(me.documents);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (k: string) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  const photo = (kind: string, label: string, hint?: string, compact?: boolean) => (
    <LivePhoto
      kind={kind}
      label={label}
      hint={hint}
      compact={compact}
      uploaded={docs.includes(kind)}
      onUploaded={(k) => setDocs((d) => Array.from(new Set([...d, k])))}
    />
  );

  async function save() {
    setBusy(true);
    setProblem("");
    try {
      const saved = await riderApi.saveStep(step, v);
      if (step === "guarantor") {
        try {
          window.localStorage.removeItem(draftKey(me.id));
        } catch {
          // Nothing was kept.
        }
      }
      onSaved(saved);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      onBack={onBack}
      title={TITLE[step]}
      footer={
        <>
          {problem && <p className="mb-2 text-center text-[15px] text-rose-300">{problem}</p>}
          <BigButton onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save and continue"}
          </BigButton>
        </>
      }
    >
      {INTRO[step] && <p className="mb-5 text-[17px] leading-relaxed text-r-fg/70">{INTRO[step]}</p>}
      <div className="space-y-5">
        {step === "details" && (
          <>
            <Field label="Full name" value={me.name} onChange={() => {}} hint="To change your name, call Parcela." />
            <Field label="Date of birth" value={v.dateOfBirth} onChange={set("dateOfBirth")} type="date" />
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-r-fg/80">Area you live in</span>
              <select
                value={v.area}
                onChange={(e) => set("area")(e.target.value)}
                className="h-[52px] w-full rounded-xl border border-white/10 bg-r-card px-3.5 text-[16px] text-r-fg outline-none"
              >
                {AREAS.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {step === "ghana-card" && (
          <>
            <Field label="Card number" value={v.ghanaCard} onChange={set("ghanaCard")} placeholder="GHA-000000000-0" />
            <div className="grid grid-cols-2 gap-3">
              {photo("ghana-card-front", "Front", undefined, true)}
              {photo("ghana-card-back", "Back", undefined, true)}
            </div>
            <PrivacyNote />
          </>
        )}
        {step === "licence" && (
          <>
            {photo("licence", "Your riding licence", "The side with your photo")}
            <Field label="Licence number" value={v.licenceNumber} onChange={set("licenceNumber")} />
            <Field label="Expiry date" value={v.licenceExpiry} onChange={set("licenceExpiry")} type="date" hint="We'll remind you before it expires." />
          </>
        )}
        {step === "bike" && (
          <>
            <Field label="Number plate" value={v.bikePlate} onChange={set("bikePlate")} placeholder="GW 4821-23" />
            <Field label="Make and model (optional)" value={v.bikeModel} onChange={set("bikeModel")} placeholder="Haojue, Royal, Honda…" />
            {photo("bike-registration", "Registration document")}
            {photo("insurance", "Insurance certificate")}
            <Field label="Insurance expiry date" value={v.insuranceExpiry} onChange={set("insuranceExpiry")} type="date" />
            {photo("roadworthy", "Roadworthy certificate")}
            <Field label="Roadworthy expiry date" value={v.roadworthyExpiry} onChange={set("roadworthyExpiry")} type="date" />
            <div>
              <p className="text-sm font-semibold text-r-fg/80">Photos of your motorbike</p>
              <p className="mb-3 mt-1 text-[14px] text-r-fg/60">{BIKE_PHOTO_HINT}</p>
              <div className="grid grid-cols-2 gap-3">
                {BIKE_PHOTOS.map((p) => (
                  <div key={p.kind}>{photo(p.kind, p.label, undefined, true)}</div>
                ))}
              </div>
            </div>
          </>
        )}
        {step === "momo" && (
          <>
            <Pick
              label="Network"
              options={[
                { value: "MTN", label: "MTN MoMo" },
                { value: "Telecel", label: "Telecel Cash" },
                { value: "AT", label: "AT Money" },
              ]}
              value={v.momoNetwork}
              onChange={set("momoNetwork")}
            />
            <Field label="MoMo number" value={v.momoNumber} onChange={set("momoNumber")} type="tel" inputMode="tel" />
            <p className="text-[14px] text-r-fg/55">It must be registered in the name on your Ghana Card: {me.name.toUpperCase()}.</p>
          </>
        )}
        {step === "guarantor" && (
          <>
            <Field label="Guarantor's full name" value={v.guarantorName} onChange={set("guarantorName")} />
            <Field label="Their phone number" value={v.guarantorPhone} onChange={set("guarantorPhone")} type="tel" inputMode="tel" />
            <Pick
              label="How do you know them?"
              options={["Parent", "Brother or sister", "Spouse", "Employer", "Other"].map((x) => ({ value: x, label: x }))}
              value={v.guarantorRelation}
              onChange={set("guarantorRelation")}
            />
            <div className="rounded-2xl bg-amber-400/10 p-3 text-[15px] leading-relaxed text-amber-100">
              <p>Your guarantor sends this to Parcela on WhatsApp, {WHATSAPP_DISPLAY}, from their own phone:</p>
              <p className="mt-2 select-text font-semibold">{guarantorMessage(me.name)} …</p>
            </div>
            <GuarantorAsk me={me} name={v.guarantorName} phone={v.guarantorPhone} onSend={() => keepDraft(me.id, v)} />
            <p className="text-[14px] text-r-fg/60">When they have sent it, ask them for a screenshot and add it here.</p>
            {photo("guarantor-form", "Screenshot of their message", "Or a photo of a signed guarantor form")}
            <PrivacyNote />
          </>
        )}
      </div>
    </Screen>
  );
}

/**
 * Live selfie with the front camera. The team compares it with the Ghana
 * Card photo; an ID-check provider will do this automatically later.
 */
const FACE_PROMPTS = ["Look straight at the camera", "Blink slowly", "Turn your head a little to the left", "Hold still"];

/**
 * Face check with the front camera, live in the app. The photo is matched to the
 * Ghana Card by the Parcela team and becomes the rider's profile photo.
 */
export function LiveFace({ onSaved, onBack }: { onSaved: (me: RiderMe) => void; onBack: () => void }) {
  const cam = useFrontCamera();
  const input = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState(-1);
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const camProblem = cam.state === "blocked" || cam.state === "unsupported" ? CAMERA_HELP[cam.state] : "";
  const scanning = prompt >= 0 && prompt < FACE_PROMPTS.length;

  async function save(image: string) {
    setBusy(true);
    setProblem("");
    try {
      await riderApi.uploadDocument("selfie", image);
      onSaved(await riderApi.saveStep("face"));
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function begin() {
    setShot(null);
    if (await cam.start()) setPrompt(0);
  }

  useEffect(() => {
    if (prompt < 0) return;
    if (prompt >= FACE_PROMPTS.length) {
      const image = cam.capture(480);
      cam.stop();
      setPrompt(-1);
      if (image) {
        setShot(image);
        void save(image);
      } else setProblem("We couldn't take the photo. Try again.");
      return;
    }
    const id = setTimeout(() => setPrompt((p) => p + 1), 1600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  async function pick(file?: File) {
    if (!file) return;
    const image = await resizePhoto(file, 480).catch(() => null);
    if (input.current) input.current.value = "";
    if (!image) return setProblem("That photo could not be read. Try again.");
    setShot(image);
    await save(image);
  }

  const live = cam.state === "live";
  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="ride-keep-dark relative flex h-[56%] shrink-0 flex-col items-center justify-center rounded-b-[34px] bg-black text-white">
        <button
          type="button"
          onClick={() => {
            cam.stop();
            onBack();
          }}
          aria-label="Back"
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex size-11 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="relative flex size-[17rem] items-center justify-center">
          {[100, 78, 56].map((p) => (
            <span key={p} className="absolute rounded-full border border-white/[0.09]" style={{ width: `${p}%`, height: `${p}%` }} />
          ))}
          <span
            className={cn(
              "relative flex items-center justify-center overflow-hidden rounded-full transition-all duration-500",
              live || shot ? "size-[11rem]" : "size-32 bg-[#2a2e2c]",
              shot && !busy && !problem && "ring-4 ring-leaf",
            )}
          >
            <CameraView video={cam.video} hidden={!live} />
            {shot && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shot} alt="Your face" className="absolute inset-0 size-full -scale-x-100 object-cover" />
            )}
            {!live && !shot && (cam.state === "starting" ? <Loader2 className="size-10 animate-spin text-leaf" /> : <ScanFace className="size-12 text-white" strokeWidth={1.5} />)}
            {busy && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                <Loader2 className="size-9 animate-spin text-leaf" />
              </span>
            )}
          </span>
        </div>
        <p className="mt-2 text-[15px] font-medium text-white/80" aria-live="polite">
          {scanning ? FACE_PROMPTS[prompt] : busy ? "Saving…" : live ? "Hold still" : "Hold your phone at eye level"}
        </p>
        {scanning && (
          <div className="mt-3 flex gap-1.5">
            {FACE_PROMPTS.map((p, i) => (
              <span key={p} className={cn("h-1 w-6 rounded-full transition-colors", i < prompt ? "bg-leaf" : "bg-white/15")} />
            ))}
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-5">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 text-[12px] uppercase tracking-[0.12em] text-r-fg/45">
          <span>Face check</span>
          <span>Checked against your Ghana Card</span>
        </div>
        <h1 className="font-display mt-4 text-[1.9rem] font-normal leading-[1.1] tracking-[-0.02em]">
          Show us
          <br />
          it&apos;s really you
        </h1>
        <p className="mt-2 text-[15px] leading-snug text-r-fg/55">
          Plain background, good light, no cap or sunglasses. This becomes your profile photo and goes on your ID card.
        </p>
        {(problem || camProblem) && <p className="mt-3 rounded-2xl bg-amber-400/10 p-3 text-[14px] text-amber-100">{problem || camProblem}</p>}
        <div className="mt-auto pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <button
            type="button"
            disabled={busy || scanning || cam.state === "starting"}
            onClick={() => (camProblem ? input.current?.click() : void begin())}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf disabled:opacity-50"
          >
            <Camera className="size-5" />
            {scanning ? "Checking…" : cam.state === "starting" ? "Opening camera…" : camProblem ? "Take a selfie instead" : shot ? "Try again" : "Start face check"}
          </button>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[12px] text-r-fg/45">
            <Lock className="size-3" /> Only Parcela&apos;s checking team sees this photo.
          </p>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  );
}
