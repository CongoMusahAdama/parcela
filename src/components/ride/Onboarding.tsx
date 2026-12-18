"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bike,
  Camera,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  HardHat,
  IdCard,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  PhoneCall,
  ScanFace,
  Search,
  ShieldCheck,
  Smartphone,
  Users,
  UserRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CITY_NAMES, cleanPlace, joinPlace, placesIn } from "@/lib/city-places";
import { CAMERA_HELP, CameraView, useFrontCamera } from "@/components/ride/face-camera";
import { resizePhoto } from "@/lib/rider-card";
import { BigButton, Card, Chip, CodeBoxes, Field, Mark, Screen, Sheet } from "@/components/ride/ui";
import { AREAS } from "@/components/home/PricingSection";
import { RIDER_SUPPORT, WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from "@/components/ride/support";
import { RIDER, RIDER_SHARE, SIGNUP_STEPS, type StepId } from "@/components/ride/mock";

const STEP_ICON: Record<StepId, typeof IdCard> = {
  details: UserRound,
  "ghana-card": IdCard,
  photo: Camera,
  licence: FileText,
  bike: Bike,
  ppe: HardHat,
  momo: Smartphone,
  guarantor: Users,
  face: ScanFace,
};

/* ------------------------------------------------------------------ */

const SPLASHES = [
  {
    src: "/ride/rider-start.jpg",
    position: "object-center",
    title: (
      <>
        Your bike.
        <br />
        Your <span className="text-leaf">income.</span>
      </>
    ),
    text: `Deliver for shops and online sellers near you, and keep ${RIDER_SHARE * 100}% of every delivery fee.`,
  },
  {
    src: "/ride/rider-box.jpg",
    position: "object-[40%_center]",
    title: (
      <>
        Paid the moment
        <br />
        you <span className="text-leaf">deliver.</span>
      </>
    ),
    text: "Your earnings go straight into your Parcela wallet. Withdraw to MoMo any time.",
  },
  {
    src: "/landing/pricing-rider.webp",
    position: "object-[22%_center]",
    title: (
      <>
        Ride with
        <br />
        <span className="text-leaf">Parcela.</span>
      </>
    ),
    text: "Go online when you're free, and offline when you're done.",
  },
] as const;

/** How long each splash stays before moving on by itself. */
const AUTO_MS = 4500;

/**
 * First thing a rider sees: full-photo splash screens that slide by
 * themselves and can be swiped (finger or mouse), ending on the choice to
 * sign up or log in.
 */
export function Welcome({ onSignUp, onLogin }: { onSignUp: () => void; onLogin: () => void }) {
  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState<{ startX: number; dx: number; width: number } | null>(null);
  const last = SPLASHES.length - 1;
  const go = (i: number) => setIndex(Math.max(0, Math.min(last, i)));

  // Move on by itself, but not past the last screen, and not mid-swipe.
  // Changing `index` restarts the timer, so a manual swipe gets a full turn.
  useEffect(() => {
    if (index >= last || drag) return;
    const id = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), AUTO_MS);
    return () => clearTimeout(id);
  }, [index, last, drag]);

  // Resist at the ends, like a native carousel.
  const dx = drag ? ((index === 0 && drag.dx > 0) || (index === last && drag.dx < 0) ? drag.dx / 3 : drag.dx) : 0;

  return (
    <div
      className="ride-keep-dark relative flex h-full min-h-0 touch-pan-y select-none flex-col overflow-hidden bg-black text-white"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ startX: e.clientX, dx: 0, width: e.currentTarget.clientWidth });
      }}
      onPointerMove={(e) => drag && setDrag({ ...drag, dx: e.clientX - drag.startX })}
      onPointerUp={() => {
        if (drag && Math.abs(drag.dx) > Math.min(60, drag.width * 0.18)) go(index + (drag.dx < 0 ? 1 : -1));
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {/* Photos and words slide together */}
      <div
        className={cn("absolute inset-0 flex", !drag && "transition-transform duration-500 ease-[cubic-bezier(.22,.8,.3,1)]")}
        style={{ transform: `translateX(calc(${-index * 100}% + ${dx}px))` }}
      >
        {SPLASHES.map((s, i) => (
          <div key={s.src} className="relative h-full w-full shrink-0" aria-hidden={i !== index}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.src} alt="" draggable={false} className={cn("absolute inset-0 size-full object-cover", s.position)} />
            {/* Only a soft shade where the text sits, so the photo stays clear */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black/85 via-black/55 to-transparent" />
            <div
              className={cn(
                "absolute inset-x-0 px-5",
                i === last ? "bottom-[calc(13.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(8.5rem+env(safe-area-inset-bottom))]",
              )}
            >
              <h1 className="font-body text-[2.4rem] font-semibold leading-[1.08] tracking-[-0.025em]">{s.title}</h1>
              <p className="mt-3 max-w-[20rem] text-[17px] leading-relaxed text-white/80">{s.text}</p>
            </div>
          </div>
        ))}
      </div>

      <header className="relative flex items-center gap-2.5 px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Mark className="size-9" />
        <span className="font-body text-lg font-semibold">Parcela</span>
        {index < last && (
          <button
            type="button"
            onClick={() => go(last)}
            className="ml-auto rounded-full px-3 py-2 text-sm font-semibold text-white/85 hover:text-white"
          >
            Skip
          </button>
        )}
      </header>

      <div className="relative mt-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-1.5">
          {SPLASHES.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => go(i)}
              aria-label={`Screen ${i + 1} of ${SPLASHES.length}`}
              aria-current={i === index}
              className="flex h-6 items-center"
            >
              <span className="relative block h-1.5 overflow-hidden rounded-full bg-white/35 transition-all duration-300" style={{ width: i === index ? 28 : 6 }}>
                {/* Fills up while the screen waits to move on */}
                {i === index && (
                  <span
                    key={`${index}-${drag ? "hold" : "run"}`}
                    className="absolute inset-y-0 left-0 rounded-full bg-leaf"
                    style={
                      index < last && !drag
                        ? { animation: `ride-fill ${AUTO_MS}ms linear forwards` }
                        : { width: "100%" }
                    }
                  />
                )}
              </span>
            </button>
          ))}
        </div>

        {index < last ? (
          <button
            type="button"
            onClick={() => go(index + 1)}
            className="mt-5 flex h-16 w-full items-center justify-between rounded-full bg-[#ffffff] p-2 pr-6 shadow-[0_10px_30px_rgb(0_0_0/0.3)] transition active:scale-[0.99]"
          >
            <span className="font-body flex h-full items-center rounded-full bg-leaf px-8 text-[17px] font-semibold text-r-onleaf">
              {index === 0 ? "Get started" : "Next"}
            </span>
            <span className="flex items-center text-[#0e100f]" aria-hidden>
              <ChevronRight className="-mr-2.5 size-5 opacity-40" />
              <ChevronRight className="-mr-2.5 size-5 opacity-70" />
              <ChevronRight className="size-5" />
            </span>
          </button>
        ) : (
          <div className="mt-5 space-y-3">
            <button type="button" onClick={onSignUp} className="font-display flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-bold transition-[transform,background-color] active:scale-[0.98] bg-[#88e07b] text-[#0b1a12] hover:bg-[#9be88f]">
              Become a Parcela rider
            </button>
            <button type="button" onClick={onLogin} className="font-display flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-bold transition-[transform,background-color] active:scale-[0.98] bg-[#ffffff] text-[#0e100f] hover:bg-[#eef2ef]">
              I already have an account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Top of the sign-up and log-in screens: back, step bars, close. */
function WizardTop({
  step,
  total,
  onBack,
  onClose,
}: {
  step?: number;
  total?: number;
  onBack?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-[max(0.9rem,env(safe-area-inset-top))]">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-10 items-center justify-center rounded-full bg-r-card">
          <ArrowLeft className="size-5" />
        </button>
      ) : (
        <span className="flex items-center gap-2">
          <Mark className="size-8" />
          <span className="text-[16px] font-semibold">Parcela</span>
        </span>
      )}
      {total ? (
        <div className="flex flex-1 items-center gap-1.5" aria-label={`Step ${(step ?? 0) + 1} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= (step ?? 0) ? "bg-leaf" : "bg-white/10")} />
          ))}
        </div>
      ) : (
        <span className="flex-1" />
      )}
      <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full bg-r-card">
        <X className="size-5" />
      </button>
    </div>
  );
}

/** A photo card with a short line on it, for the first screen of a form. */
function PhotoCard({ src, position, tag }: { src: string; position: string; tag: string }) {
  return (
    <div className="relative h-52 overflow-hidden rounded-[24px] bg-r-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden className={cn("size-full object-cover", position)} />
      <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-r-app px-3 py-1.5 text-[13px] font-medium">
        <span className="size-2 rounded-full bg-leaf" />
        {tag}
      </span>
    </div>
  );
}

const EXPERIENCE = [
  { value: "1-2", label: "1 to 2 years" },
  { value: "3-5", label: "3 to 5 years" },
  { value: "5+", label: "More than 5 years" },
  { value: "<1", label: "Less than 1 year" },
] as const;

const BIKE = [
  { value: "own", label: "Yes, it's mine" },
  { value: "owner", label: "I ride it for the owner" },
  { value: "none", label: "I don't have one yet" },
] as const;

const PILL = "flex h-14 w-full items-center gap-2 rounded-full border px-5 text-left transition-colors";
const pillTone = (bad: boolean, focus = false) =>
  bad ? "border-rose-400/70 bg-rose-500/[0.07]" : focus ? "border-leaf bg-r-card" : "border-white/10 bg-r-card";

/** A rounded field with its name inside, and a short warning on the right when it's missing. */
function PillField({
  label,
  value,
  onChange,
  error,
  type = "text",
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
  inputMode?: "tel" | "text";
}) {
  const [focus, setFocus] = useState(false);
  const up = focus || value.length > 0;
  return (
    <label className={cn(PILL, "relative", pillTone(!!error, focus))}>
      <span className="relative flex h-full min-w-0 flex-1 flex-col justify-center">
        <span className={cn("pointer-events-none transition-all", up ? "text-[11px] text-r-fg/50" : "text-[16px] text-r-fg/45")}>{label}*</span>
        <input
          type={type}
          inputMode={inputMode}
          value={value}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(e) => onChange(e.target.value)}
          className={cn("ride-input w-full bg-transparent text-[16px] text-r-fg outline-none", up ? "h-6" : "absolute inset-0 opacity-0")}
        />
      </span>
      {error && <span className="shrink-0 text-[12px] text-rose-300">{error}</span>}
    </label>
  );
}

/** A rounded drop-down: tap to open the choices underneath. */
function PillSelect({
  label,
  value,
  onChange,
  options,
  error,
  search = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[];
  error?: string;
  search?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const chosen = options.find((o) => o.value === value);
  const shown = options.filter((o) => o.label.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="relative">
      {/* Tap outside to close */}
      {open && <button type="button" aria-label="Close list" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cn(PILL, pillTone(!!error && !open, open))}>
        <span className="flex min-w-0 flex-1 flex-col justify-center">
          <span className={cn("truncate", chosen ? "text-[11px] text-r-fg/50" : "text-[16px] text-r-fg/45")}>{label}*</span>
          {chosen && <span className="truncate text-[16px]">{chosen.label}</span>}
        </span>
        {error && !open && <span className="shrink-0 text-[12px] text-rose-300">{error}</span>}
        <ChevronDown className={cn("size-5 shrink-0 rotate-180 text-r-fg/60 transition-transform", open && "rotate-0")} />
      </button>
      {open && (
        // Opens upwards, above the field, so the keyboard and the Continue button never cover it.
        <div className="absolute inset-x-0 bottom-full z-30 mb-2 flex flex-col-reverse overflow-hidden rounded-[24px] bg-r-card shadow-[0_-12px_40px_rgba(0,0,0,0.45)] ring-1 ring-white/10">
          {search && (
            <label className="flex h-12 shrink-0 items-center gap-2 border-t border-white/[0.07] px-4">
              <Search className="size-4 text-r-fg/45" />
              <input
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="Search"
                className="ride-input min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/40"
              />
            </label>
          )}
          <ul className="max-h-[min(15rem,45dvh)] overflow-y-auto py-1">
            {shown.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                    setFind("");
                  }}
                  className="flex h-12 w-full items-center justify-between px-5 text-left text-[15px] hover:bg-white/[0.04]"
                >
                  {o.label}
                  {o.value === value && <Check className="size-4 text-leaf" strokeWidth={3} />}
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-5 py-3 text-[14px] text-r-fg/50">Nothing found.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Top of sign-up and log-in: the New rider / Log in switch and a close button. */
function AuthTop({ mode, onSwitch, onClose }: { mode: "join" | "login"; onSwitch: () => void; onClose: () => void }) {
  return (
    <div className="relative flex shrink-0 items-center justify-center px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="grid grid-cols-2 rounded-full bg-r-card p-1 text-[14px] ring-1 ring-white/[0.06]">
        {(["join", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={m === mode ? undefined : onSwitch}
            aria-pressed={m === mode}
            className={cn("h-9 rounded-full px-5 font-medium transition-colors", m === mode ? "bg-leaf text-r-onleaf" : "text-r-fg/55")}
          >
            {m === "join" ? "New rider" : "Log in"}
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex size-10 items-center justify-center">
        <X className="size-6" />
      </button>
    </div>
  );
}

/**
 * Sign-up form: one short form with rounded fields. Missing answers are
 * marked when the rider taps Continue; then an SMS code confirms the phone.
 */
export function PhoneStep({
  onNext,
  onBack,
  onLogin,
  onSubmit,
}: {
  onNext: () => void;
  onBack: () => void;
  onLogin: () => void;
  /** Real app: send the form; return an error message to show, or nothing. */
  onSubmit?: (v: { firstName: string; lastName: string; phone: string; area: string; experience: string; bikeOwnership: string }) => Promise<string | void>;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [town, setTown] = useState("");
  const [years, setYears] = useState("");
  const [bike, setBike] = useState("");
  const [tried, setTried] = useState(false);

  const digits = phone.replace(/\D/g, "").length;
  const errors = {
    first: !first.trim() ? "Required field" : "",
    last: !last.trim() ? "Required field" : "",
    phone: !digits ? "Required field" : digits < 9 || digits > 12 ? "Enter a valid number" : "",
    city: !city ? "Required field" : "",
    town: !town ? "Required field" : "",
    years: !years ? "Required field" : "",
    bike: !bike ? "Required field" : "",
  };
  const blocked = years === "<1" || bike === "none";
  const ok = Object.values(errors).every((e) => !e) && !blocked;
  const show = (k: keyof typeof errors) => (tried ? errors[k] : "");

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <AuthTop mode="join" onSwitch={onLogin} onClose={onBack} />
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-3">
        <div className="text-center">
          <p className="text-[15px] text-r-fg/60">Registration form</p>
          <h1 className="font-display mt-0.5 text-[1.35rem] font-semibold">Parcela rider</h1>
        </div>
        <div className="mt-5 space-y-3">
          <PillField label="First name" value={first} onChange={setFirst} error={show("first")} />
          <PillField label="Last name" value={last} onChange={setLast} error={show("last")} />
          <PillField label="Phone number" value={phone} onChange={setPhone} type="tel" inputMode="tel" error={phone && digits < 9 && tried ? "Enter a valid number" : show("phone")} />
          <PillSelect
            label="City you live in"
            value={city}
            onChange={(v) => {
              setCity(v);
              setTown("");
            }}
            options={CITY_NAMES.map((c) => ({ value: c, label: c }))}
            error={show("city")}
            search
          />
          {city && (
            <PillSelect
              key={city}
              label={`Town in ${city}`}
              value={town}
              onChange={setTown}
              options={placesIn(city).map((p) => ({ value: p, label: p }))}
              error={show("town")}
              search
            />
          )}
          <PillSelect label="Riding experience" value={years} onChange={setYears} options={EXPERIENCE} error={show("years")} />
          <PillSelect label="Do you have a motorbike?" value={bike} onChange={setBike} options={BIKE} error={show("bike")} />
        </div>
        <p className="mt-3 px-2 text-[13px] text-r-fg/45">Use the name on your Ghana Card.</p>
        {blocked && (
          <p className="mt-3 rounded-[20px] bg-amber-400/10 px-4 py-3 text-[14px] text-amber-100">
            {years === "<1"
              ? "You need at least 1 year of riding to join. You're welcome to apply when you get there."
              : "You need a motorbike to deliver with Parcela. Apply once you have one."}
          </p>
        )}
      </div>
      <div className="shrink-0 space-y-2.5 border-t border-white/[0.06] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!ok) return setTried(true);
            if (!onSubmit) return onNext();
            setBusy(true);
            setProblem("");
            const err = await onSubmit({ firstName: first.trim(), lastName: last.trim(), phone, area: cleanPlace(joinPlace(city, town)), experience: years, bikeOwnership: bike });
            setBusy(false);
            if (err) setProblem(err);
          }}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf transition-transform active:scale-[0.99]"
        >
          {busy ? "Sending the code…" : "Continue"} {!busy && <ArrowRight className="size-5" />}
        </button>
        {problem && <p className="text-center text-[14px] text-rose-300">{problem}</p>}
        <p className="text-center text-[12px] text-r-fg/45">
          We&apos;ll text you a code. You&apos;ll read and accept our{" "}
          <a href="/ride/terms" target="_blank" rel="noopener noreferrer" className="underline">
            rider terms
          </a>{" "}
          before you send your application.
        </p>
      </div>
    </div>
  );
}

/** Shown once the phone number is confirmed: thanks, and what to do next. */
const NEXT_STEPS = [
  { title: "Add your documents", text: "Finish within a few days" },
  { title: "We review your application", text: "Usually 1 to 3 working days" },
  { title: "Short training, then ride", text: "Get your bag and go online" },
];

export function ThankYou({ onNext, onClose }: { onNext: () => void; onClose: () => void }) {
  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-r-app text-r-fg">
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex size-10 items-center justify-center">
        <X className="size-6" />
      </button>
      <div className="flex min-h-0 flex-1 animate-[ride-in_.35s_ease-out] flex-col items-center justify-center overflow-y-auto px-6 py-10 text-center">
        <span className="relative flex size-36 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-leaf/[0.06]" />
          <span className="absolute inset-4 rounded-full bg-leaf/[0.1]" />
          <span className="relative flex size-20 items-center justify-center rounded-full bg-leaf text-r-onleaf">
            <Check className="size-10" strokeWidth={2.8} />
          </span>
        </span>
        <h1 className="font-display mt-5 text-[1.75rem] font-semibold leading-tight tracking-[-0.02em]">
          Thank you for
          <br />
          registering!
        </h1>
        <p className="mt-2.5 max-w-[18rem] text-[15px] leading-relaxed text-r-fg/60">Your rider account is ready. Here&apos;s what happens next.</p>

        <ol className="mt-7 w-full rounded-[24px] bg-r-card p-2 text-left ring-1 ring-white/[0.06]">
          {NEXT_STEPS.map((st, i) => (
            <li key={st.title} className={cn("flex items-center gap-3.5 px-3 py-3", i > 0 && "border-t border-white/[0.05]")}>
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold",
                  i === 0 ? "bg-leaf text-r-onleaf" : "bg-white/[0.07] text-r-fg/60",
                )}
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">{st.title}</span>
                <span className="block text-[13px] text-r-fg/50">{i === 0 ? `Within ${FINISH_WITHIN_DAYS} days` : st.text}</span>
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-5 text-[13px] text-r-fg/50">
          Need help? Call <b className="font-semibold text-r-fg/80">{WHATSAPP_DISPLAY}</b>
        </p>
      </div>
      <div className="shrink-0 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <button
          type="button"
          onClick={onNext}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf"
        >
          Continue my application <ArrowRight className="size-5" />
        </button>
      </div>
    </div>
  );
}

/** Seconds before a rider can ask for another code (SMS can be slow). */
const RESEND_AFTER = 90;

export function CodeStep({
  onNext,
  onBack,
  phone = RIDER.phone,
  onVerify,
  onResend,
  sampleCode,
}: {
  onNext: () => void;
  onBack: () => void;
  phone?: string;
  /** Real app: check the code; return an error message, or nothing when it's right. */
  onVerify?: (code: string) => Promise<string | void>;
  onResend?: () => Promise<void>;
  /** Shown on localhost, where SMS is off. */
  sampleCode?: string;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function go() {
    if (!onVerify) return onNext();
    setBusy(true);
    setProblem("");
    const err = await onVerify(code);
    setBusy(false);
    if (err) setProblem(err);
  }
  const [seconds, setSeconds] = useState(RESEND_AFTER);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <Screen onBack={onBack} footer={<BigButton onClick={go} disabled={code.length < 6 || busy}>{busy ? "Checking…" : "Continue"}</BigButton>}>
      <h1 className="font-display mt-2 text-3xl font-semibold leading-tight">Enter the code</h1>
      <p className="mt-2 text-[17px] text-r-fg/65">
        Sent by SMS to <b className="text-r-fg">{phone}</b>.
      </p>
      <div className="mt-8">
        <CodeBoxes length={6} value={code} onChange={setCode} />
      </div>
      {problem && <p className="mt-4 text-center text-[15px] text-rose-300">{problem}</p>}
      <p className="mt-5 text-center text-[13px] text-r-fg/45">SMS can take a few minutes. Your code works for 30 minutes.</p>
      <p className="mt-3 text-center text-[15px] text-r-fg/60">
        {seconds > 0 ? (
          <>
            Didn&apos;t get it? Send again in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </>
        ) : (
          <button type="button" className="font-semibold text-leaf underline" onClick={() => { setSeconds(RESEND_AFTER); void onResend?.(); }}>
            Send the code again
          </button>
        )}
      </p>
      {(!onVerify || sampleCode) && (
        <button type="button" onClick={() => setCode(sampleCode ?? "482913")} className="mx-auto mt-8 block text-sm text-r-fg/40 underline">
          Fill in the test code
        </button>
      )}
    </Screen>
  );
}

/* ------------------------------------------------------------------ */

/** Days a new rider has to finish the application after registering. */
export const FINISH_WITHIN_DAYS = 7;

/**
 * Where a rider lands after registering, until their application is sent:
 * a reminder to finish it within a few days, the next step, and help.
 */
export function ApplicantHome({
  done,
  onContinue,
  onOpen,
  onLogOut,
  rider = RIDER,
  createdAt,
}: {
  done: StepId[];
  onContinue: () => void;
  onOpen: (id: StepId) => void;
  onLogOut: () => void;
  rider?: { name: string; firstName: string; phone: string };
  /** When the rider signed up: the 7 days count from here. */
  createdAt?: string;
}) {
  const RIDER = rider;
  const total = SIGNUP_STEPS.length;
  const count = SIGNUP_STEPS.filter((s) => done.includes(s.id)).length;
  const next = SIGNUP_STEPS.find((s) => !done.includes(s.id));
  const dueMs = (createdAt ? new Date(createdAt).getTime() : Date.now()) + FINISH_WITHIN_DAYS * 86_400_000;
  const daysLeft = Math.max(0, Math.ceil((dueMs - Date.now()) / 86_400_000));
  const deadline = new Date(dueMs).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const help = whatsappLink(`Hello Parcela, I'm ${RIDER.name} (${RIDER.phone}). I need help with my rider application.`);
  const pct = count / total;

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-leaf/15 text-[15px] font-semibold text-leaf">
            {RIDER.name
              .split(" ")
              .map((w) => w[0])
              .join("")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-r-fg/50">Welcome to Parcela</p>
            <p className="text-[17px] font-semibold leading-tight">Hi, {RIDER.firstName}</p>
          </div>
          <a href={help} target="_blank" rel="noopener noreferrer" aria-label="Help on WhatsApp" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <MessageCircle className="size-[18px]" />
          </a>
          <button type="button" onClick={onLogOut} aria-label="Log out" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <LogOut className="size-[18px]" />
          </button>
        </header>

        {/* Progress and the one thing to do */}
        <section className="mt-5 rounded-[28px] bg-r-card p-5 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-1 text-[12px] font-semibold text-amber-300">
                <Clock className="size-3.5" /> {daysLeft === 1 ? "1 day left" : `${daysLeft} days left`}
              </span>
              <h1 className="font-display mt-3 text-[1.45rem] font-semibold leading-tight tracking-[-0.01em]">Finish your application</h1>
              <p className="mt-1 text-[14px] text-r-fg/55">Due by {deadline}</p>
            </div>
            <span className="relative flex size-[5.5rem] shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="50" cy="50" r="43" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="9" />
                <circle cx="50" cy="50" r="43" fill="none" stroke="#88e07b" strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(pct * 100, 3)} 100`} />
              </svg>
              <span className="text-center leading-none">
                <span className="block text-[1.3rem] font-semibold">
                  {count}/{total}
                </span>
                <span className="text-[11px] text-r-fg/50">done</span>
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={onContinue}
            className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf"
          >
            {next ? `Continue: ${next.label}` : "Review and send"} <ArrowRight className="size-5" />
          </button>
        </section>

        {/* Every step, so riders see what's left */}
        <h2 className="mt-6 px-1 text-[13px] font-medium text-r-fg/45">Your steps</h2>
        <ul className="mt-2 overflow-hidden rounded-[24px] bg-r-card ring-1 ring-white/[0.06]">
          {SIGNUP_STEPS.map((s, i) => {
            const Icon = STEP_ICON[s.id];
            const isDone = done.includes(s.id);
            const isNext = s.id === next?.id;
            return (
              <li key={s.id} className={cn(i > 0 && "border-t border-white/[0.05]")}>
                <button type="button" onClick={() => onOpen(s.id)} className="flex min-h-[58px] w-full items-center gap-3.5 px-4 text-left">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full",
                      isDone ? "bg-leaf text-r-onleaf" : isNext ? "bg-leaf/15 text-leaf" : "bg-white/[0.06] text-r-fg/50",
                    )}
                  >
                    {isDone ? <Check className="size-4" strokeWidth={3} /> : <Icon className="size-[18px]" />}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate text-[15px]", isDone ? "text-r-fg/50" : "text-r-fg/90")}>{s.label}</span>
                  {isDone ? (
                    <span className="text-[12px] text-leaf">Done</span>
                  ) : isNext ? (
                    <span className="rounded-full bg-leaf px-3 py-1 text-[12px] font-semibold text-r-onleaf">Start</span>
                  ) : (
                    <ChevronRight className="size-[18px] text-r-fg/30" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-4 flex items-center justify-center gap-2 text-[13px] text-r-fg/45">
          <Lock className="size-3.5" /> You can go online once we approve you
        </p>

        <div className="mt-5 flex items-center gap-3 rounded-[24px] bg-r-card p-4 ring-1 ring-white/[0.06]">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Need help?</span>
            <span className="block text-[13px] text-r-fg/50">{RIDER_SUPPORT.map((n) => n.display).join(" · ")}</span>
          </span>
          <a href={help} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-2 rounded-full bg-leaf/15 px-4 text-[14px] font-semibold text-leaf">
            <MessageCircle className="size-4" /> Chat
          </a>
          <a href={`tel:+${WHATSAPP_NUMBER}`} aria-label="Call Parcela" className="flex size-11 items-center justify-center rounded-full bg-white/[0.06]">
            <Phone className="size-4" />
          </a>
        </div>
      </div>
    </div>
  );
}

export function Checklist({
  done,
  onOpen,
  onSubmit,
  onBack,
}: {
  done: StepId[];
  onOpen: (id: StepId) => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const count = SIGNUP_STEPS.filter((s) => done.includes(s.id)).length;
  const all = count === SIGNUP_STEPS.length;
  const next = SIGNUP_STEPS.find((s) => !done.includes(s.id));
  return (
    <Screen
      onBack={onBack}
      title="Your application"
      footer={
        all ? (
          <BigButton onClick={onSubmit}>Send my application</BigButton>
        ) : (
          <BigButton onClick={() => next && onOpen(next.id)} icon={<ChevronRight className="order-last size-5" />}>
            Next: {next?.label}
          </BigButton>
        )
      }
    >
      <Card tone="ink" className="mt-1">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-sm text-white/60">Steps finished</p>
            <p className="font-display text-3xl font-semibold">
              {count} <span className="text-white/40">of {SIGNUP_STEPS.length}</span>
            </p>
          </div>
          <p className="max-w-[9rem] text-right text-sm text-white/60">Saved as you go. Come back any time.</p>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-leaf transition-[width] duration-500" style={{ width: `${(count / SIGNUP_STEPS.length) * 100}%` }} />
        </div>
      </Card>

      <ul className="mt-4 space-y-2">
        {SIGNUP_STEPS.map((step, i) => {
          const finished = done.includes(step.id);
          const Icon = STEP_ICON[step.id];
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onOpen(step.id)}
                className="flex w-full items-center gap-3 rounded-3xl bg-r-card p-3.5 text-left ring-1 ring-white/[0.07] active:bg-r-card2"
              >
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                    finished ? "bg-leaf/15 text-leaf" : "bg-r-card2 text-r-fg/60",
                  )}
                >
                  {finished ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-display block font-bold">
                    {i + 1}. {step.label}
                  </span>
                  <span className="block truncate text-sm text-r-fg/55">{finished ? "Done" : step.detail}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-r-fg/30" />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex items-start gap-2 text-sm text-r-fg/55">
        <Lock className="mt-0.5 size-4 shrink-0" /> Your documents are only seen by the Parcela team checking your application.
      </p>
    </Screen>
  );
}

/* ------------------------------------------------------------------ */

/** A photo taken with the camera now. Gallery photos are not accepted. */
export function PhotoSlot({ label, hint, compact }: { label: string; hint?: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          "relative flex aspect-[1.58] w-full flex-col items-center justify-center gap-1.5 overflow-hidden text-center",
          compact ? "rounded-2xl" : "rounded-3xl",
          photo ? "bg-r-card2" : "border-2 border-dashed border-white/20 bg-r-card text-r-fg/60",
        )}
      >
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        {photo ? (
          <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-leaf text-r-onleaf">
            <Check className="size-4" strokeWidth={3} />
          </span>
        ) : (
          <>
            <span className={cn("flex items-center justify-center rounded-full bg-leaf/15 text-leaf", compact ? "size-10" : "size-12")}>
              <Camera className={compact ? "size-5" : "size-6"} />
            </span>
            <span className={cn("font-display font-bold text-r-fg", compact && "text-[15px]")}>{label}</span>
            {hint && !compact && <span className="px-6 text-sm">{hint}</span>}
          </>
        )}
      </button>
      {photo && <p className="mt-1.5 text-center text-[13px] text-r-fg/55">{label} · tap to retake</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) setPhoto(URL.createObjectURL(file));
        }}
      />
    </div>
  );
}

/** Reassures riders about their ID documents. */
export function PrivacyNote() {
  return (
    <p className="flex items-start gap-2.5 rounded-2xl bg-white/[0.04] p-3.5 text-[13px] leading-relaxed text-r-fg/60">
      <Lock className="mt-0.5 size-4 shrink-0 text-leaf" />
      <span>
        Kept private and encrypted. Only Parcela&apos;s checking team can see it, and we use it only to confirm who you are.
      </span>
    </p>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-r-fg/80">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => onChange(o)}
            aria-pressed={value === o}
            className={cn(
              "min-h-12 rounded-2xl px-4 text-[15px] font-semibold ring-1",
              value === o ? "bg-r-card2 text-white ring-white/10" : "bg-r-card text-r-fg ring-white/15",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const STEP_INTRO: Partial<Record<StepId, string>> = {
  "ghana-card": "Your card number and a photo of each side.",
  licence: "Your DVLA licence must cover motorbikes (Class A).",
  bike: "We need the papers for the motorbike you will deliver with.",
  ppe: "Wear your helmet and reflective vest, and take a photo in a mirror or ask a friend.",
  momo: "Your earnings are paid only to this number, and it must be registered in your own name.",
  guarantor: "Someone who knows you well and agrees to vouch for you. We will call them.",
};

export function StepForm({ step, onDone, onBack }: { step: StepId; onDone: () => void; onBack: () => void }) {
  const meta = SIGNUP_STEPS.find((s) => s.id === step)!;
  const [v, setV] = useState<Record<string, string>>({});
  const set = (k: string) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  const tooNew = step === "details" && v.years === "Less than 1";

  return (
    <Screen
      onBack={onBack}
      title={meta.label}
      footer={
        <BigButton onClick={onDone} disabled={tooNew}>
          Save and continue
        </BigButton>
      }
    >
      {STEP_INTRO[step] && <p className="mb-5 text-[17px] leading-relaxed text-r-fg/70">{STEP_INTRO[step]}</p>}
      <div className="space-y-5">
        {step === "details" && (
          <>
            <Field label="Full name, as on your Ghana Card" value={v.name ?? RIDER.name} onChange={set("name")} />
            <Field label="Date of birth" value={v.dob ?? "14 / 05 / 1996"} onChange={set("dob")} inputMode="numeric" />
            <Field label="Where do you live?" value={v.area ?? "Kwesimintsim"} onChange={set("area")} hint="Your town or area in Sekondi-Takoradi" />
            <Choice label="How long have you ridden a motorbike?" options={["Less than 1", "1–2 years", "3–5 years", "Over 5 years"]} value={v.years ?? "3–5 years"} onChange={set("years")} />
            {tooNew && <p className="rounded-2xl bg-amber-400/10 p-3 text-[15px] text-amber-100">You need at least 1 year of riding to deliver with Parcela.</p>}
          </>
        )}
        {step === "ghana-card" && (
          <>
            <Field label="Card number" value={v.card ?? ""} onChange={set("card")} placeholder="GHA-000000000-0" />
            <div className="grid grid-cols-2 gap-3">
              <PhotoSlot label="Front" compact />
              <PhotoSlot label="Back" compact />
            </div>
            <PrivacyNote />
          </>
        )}
        {step === "licence" && (
          <>
            <PhotoSlot label="Your riding licence" hint="The side with your photo" />
            <Field label="Licence number" value={v.no ?? "TR-0459-21"} onChange={set("no")} />
            <Field label="Expiry date" value={v.exp ?? "27 / 12 / 2026"} onChange={set("exp")} hint="We'll remind you 14 days before it expires." />
          </>
        )}
        {step === "bike" && (
          <>
            <Field label="Number plate" value={v.plate ?? "GW 4821-23"} onChange={set("plate")} />
            <PhotoSlot label="Registration document" />
            <PhotoSlot label="Insurance certificate" />
            <Field label="Insurance expiry date" value={v.ins ?? "12 / 08 / 2027"} onChange={set("ins")} />
            <PhotoSlot label="Roadworthy certificate" />
            <Field label="Roadworthy expiry date" value={v.rw ?? "03 / 06 / 2027"} onChange={set("rw")} />
          </>
        )}
        {step === "ppe" && <PhotoSlot label="You in your helmet and vest" hint="Your face and both items should be clear" />}
        {step === "momo" && (
          <>
            <Choice label="Network" options={["MTN MoMo", "Telecel Cash", "AT Money"]} value={v.net ?? "MTN MoMo"} onChange={set("net")} />
            <Field label="MoMo number" value={v.momo ?? RIDER.momo} onChange={set("momo")} type="tel" inputMode="tel" />
            <Card tone="mint" className="flex gap-3">
              <BadgeCheck className="size-6 shrink-0 text-leaf" />
              <p className="text-[15px]">
                Registered name: <b>{RIDER.name.toUpperCase()}</b>
                <span className="block text-sm text-r-fg/60">Matches your Ghana Card</span>
              </p>
            </Card>
          </>
        )}
        {step === "guarantor" && (
          <>
            <Field label="Guarantor's full name" value={v.gn ?? RIDER.guarantor.name} onChange={set("gn")} />
            <Field label="Their phone number" value={v.gp ?? RIDER.guarantor.phone} onChange={set("gp")} type="tel" inputMode="tel" />
            <Choice label="How do you know them?" options={["Parent", "Brother or sister", "Spouse", "Employer", "Other"]} value={v.rel ?? "Brother or sister"} onChange={set("rel")} />
            <PhotoSlot label="Their Ghana Card" />
            <PhotoSlot label="Signed guarantor form" hint="Get the form from the Parcela office" />
            <p className="rounded-2xl bg-amber-400/10 p-3 text-[15px] leading-relaxed text-amber-100">
              Your guarantor agrees to pay back any cash you collect for Parcela and do not hand in.
            </p>
          </>
        )}
      </div>
    </Screen>
  );
}

/* ------------------------------------------------------------------ */

const PROMPTS = ["Look straight at the camera", "Blink slowly", "Turn your head a little to the left", "Hold still"];

/**
 * Live selfie with a liveness prompt. At sign-up it is matched to the Ghana
 * Card photo; at the start of a shift, to the approved profile photo.
 */
export function FaceCheck({ mode, onDone, onBack }: { mode: "signup" | "shift"; onDone: () => void; onBack: () => void }) {
  const [stage, setStage] = useState<"ready" | "scanning" | "matched">("ready");
  const [prompt, setPrompt] = useState(0);
  const [shot, setShot] = useState<string | null>(null);
  const cam = useFrontCamera();
  const fallback = useRef<HTMLInputElement>(null);
  const camProblem = cam.state === "blocked" || cam.state === "unsupported" ? CAMERA_HELP[cam.state] : "";

  async function begin() {
    setShot(null);
    if (!(await cam.start())) return;
    setPrompt(0);
    setStage("scanning");
  }

  useEffect(() => {
    if (stage !== "scanning") return;
    if (prompt >= PROMPTS.length) {
      setShot(cam.capture());
      cam.stop();
      setStage("matched");
      return;
    }
    const id = setTimeout(() => setPrompt((p) => p + 1), 1600);
    return () => clearTimeout(id);
  }, [stage, prompt, cam]);

  const progress = stage === "matched" ? 1 : stage === "scanning" ? Math.max(0.08, prompt / PROMPTS.length) : 0.12;
  const shift = mode === "shift";
  const caption =
    stage === "scanning" ? PROMPTS[Math.min(prompt, PROMPTS.length - 1)] : stage === "matched" ? "Match found" : "Hold your phone at eye level";

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      {/* The scanner */}
      <div className="ride-keep-dark relative flex h-[56%] shrink-0 flex-col items-center justify-center overflow-hidden rounded-b-[34px] bg-black text-white">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex size-11 items-center justify-center rounded-full bg-white/10"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="relative flex size-[17rem] items-center justify-center">
          {[100, 78, 56].map((p) => (
            <span key={p} className="absolute rounded-full border border-white/[0.09]" style={{ width: `${p}%`, height: `${p}%` }} />
          ))}
          <svg viewBox="0 0 100 100" className={cn("absolute size-[56%] -rotate-90", stage === "scanning" && "animate-[spin_3s_linear_infinite]")} aria-hidden>
            <circle
              cx="50"
              cy="50"
              r="48"
              fill="none"
              stroke="#88e07b"
              strokeWidth="2"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${stage === "scanning" ? 28 : progress * 100} 100`}
              className="transition-[stroke-dasharray] duration-700"
            />
          </svg>
          <span
            className={cn(
              "relative flex items-center justify-center overflow-hidden rounded-full transition-all duration-500",
              cam.state === "live" || shot ? "size-[9.2rem]" : "size-[5.5rem]",
              stage === "matched" ? "bg-leaf text-r-onleaf ring-4 ring-leaf" : "bg-[#2a2e2c] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]",
            )}
          >
            <CameraView video={cam.video} hidden={cam.state !== "live"} />
            {shot ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shot} alt="Your face" className="absolute inset-0 size-full -scale-x-100 object-cover" />
            ) : cam.state === "starting" ? (
              <Loader2 className="size-9 animate-spin text-leaf" />
            ) : cam.state !== "live" ? (
              <ScanFace className="size-10" strokeWidth={1.5} />
            ) : null}
            {stage === "matched" && (
              <span className="absolute bottom-1 right-1/2 flex size-9 translate-x-1/2 items-center justify-center rounded-full bg-leaf text-r-onleaf ring-4 ring-black">
                <Check className="size-5" strokeWidth={3} />
              </span>
            )}
          </span>
        </div>
        <p className="mt-2 text-[14px] text-white/65" aria-live="polite">
          {caption}
        </p>
        {stage === "scanning" && (
          <div className="mt-3 flex gap-1.5">
            {PROMPTS.map((p, i) => (
              <span key={p} className={cn("h-1 w-6 rounded-full transition-colors", i < prompt ? "bg-leaf" : "bg-white/15")} />
            ))}
          </div>
        )}
      </div>

      {/* What it is and what to do */}
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-5">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 text-[12px] uppercase tracking-[0.12em] text-r-fg/45">
          <span>{shift ? "Shift check" : "Face check"}</span>
          <span>{shift ? "Before you go online" : "Matched to Ghana Card"}</span>
        </div>
        <h1 className="font-display mt-4 text-[1.9rem] font-normal leading-[1.1] tracking-[-0.02em]">
          {stage === "matched" ? (
            shift ? (
              <>
                It&apos;s you.
                <br />
                You&apos;re good to go.
              </>
            ) : (
              <>
                Face matched.
                <br />
                Nice work.
              </>
            )
          ) : shift ? (
            <>
              Check it&apos;s you
              <br />
              before you ride
            </>
          ) : (
            <>
              Show us
              <br />
              it&apos;s really you
            </>
          )}
        </h1>
        <p className="mt-2 text-[15px] leading-snug text-r-fg/55">
          {stage === "matched"
            ? shift
              ? "Have a safe shift."
              : "Match score 96%. This photo becomes your profile picture."
            : shift
              ? "A quick selfie keeps your account and wallet safe."
              : "We match a quick selfie to your Ghana Card photo. Take off sunglasses and caps."}
        </p>
        {camProblem && <p className="mt-3 rounded-2xl bg-amber-400/10 p-3 text-[14px] text-amber-100">{camProblem}</p>}
        <input
          ref={fallback}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setShot(await resizePhoto(file, 480).catch(() => null));
            setStage("matched");
          }}
        />

        <div className="mt-auto pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          {stage === "matched" ? (
            <button type="button" onClick={onDone} className="h-14 w-full rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf">
              {shift ? "Go online" : "Continue"}
            </button>
          ) : (
            <button
              type="button"
              disabled={stage === "scanning" || cam.state === "starting"}
              onClick={() => (camProblem ? fallback.current?.click() : void begin())}
              className="h-14 w-full rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf disabled:bg-white/10 disabled:text-r-fg/50"
            >
              {stage === "scanning" ? "Checking…" : cam.state === "starting" ? "Opening camera…" : camProblem ? "Take a selfie instead" : "Start face check"}
            </button>
          )}
          {stage === "ready" && (
            <button type="button" onClick={onBack} className="mt-2 h-11 w-full text-[15px] font-medium text-r-fg/70">
              Not now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function Pending({ onApproved }: { onApproved: () => void }) {
  const steps = [
    { icon: CheckCircle2, title: "Application sent", text: "Today, 09:14", state: "done" },
    { icon: ShieldCheck, title: "Documents and face check", text: "The team is checking them now", state: "now" },
    { icon: PhoneCall, title: "We call your guarantor", text: `${RIDER.guarantor.name} · ${RIDER.guarantor.phone}`, state: "next" },
    { icon: GraduationCap, title: "Short training", text: "Using the app, delivery codes, cash rules. We'll call you to book it.", state: "next" },
    { icon: Bike, title: "Start delivering", text: "You get your Parcela bag and go online", state: "next" },
  ] as const;
  return (
    <Screen
      footer={
        <>
          <BigButton variant="light" icon={<PhoneCall className="size-5" />}>Call Parcela</BigButton>
          <button type="button" onClick={onApproved} className="mx-auto block py-1 text-sm text-r-fg/40 underline">
            Sample: skip to approved
          </button>
        </>
      }
    >
      <div className="pt-[max(1.5rem,env(safe-area-inset-top))]">
        <span className="flex size-16 items-center justify-center rounded-3xl bg-leaf/15 text-leaf">
          <Clock className="size-8" />
        </span>
        <h1 className="font-display mt-5 text-3xl font-semibold leading-tight">We&apos;re checking your application</h1>
        <p className="mt-2 text-[17px] text-r-fg/65">This usually takes 1 to 3 working days. We&apos;ll text you at each step.</p>
        <Chip tone="amber" className="mt-4">Pending review</Chip>
      </div>
      <ol className="mt-6">
        {steps.map(({ icon: Icon, title, text, state }, i) => (
          <li key={title} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < steps.length - 1 && <span className={cn("absolute left-[21px] top-11 h-[calc(100%-2.75rem)] w-0.5", state === "done" ? "bg-leaf" : "bg-white/10")} />}
            <span
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-full",
                state === "done" && "bg-leaf text-white",
                state === "now" && "bg-leaf text-r-onleaf ring-4 ring-leaf/30",
                state === "next" && "bg-r-card text-r-fg/40 ring-1 ring-white/10",
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="pt-1">
              <span className={cn("font-display block font-bold", state === "next" && "text-r-fg/50")}>{title}</span>
              <span className="block text-[15px] text-r-fg/55">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </Screen>
  );
}

/* ------------------------------------------------------------------ */

/** For riders the team signed up: log in with the one-time password from the SMS. */
export function Login({
  onNext,
  onBack,
  onSignUp,
  onLogin,
  onUseCode,
  onAskReset,
}: {
  onNext: () => void;
  onBack: () => void;
  onSignUp: () => void;
  /** Real app: ask the Parcela team to reset the password. */
  onAskReset?: (phone: string) => Promise<string | void>;
  /** Real app: log in; return an error message, or nothing. */
  onLogin?: (phone: string, password: string) => Promise<string | void>;
  /** Real app: forgot password, log in with an SMS code instead. */
  onUseCode?: (phone: string) => Promise<string | void>;
}) {
  const real = Boolean(onLogin);
  const [phone, setPhone] = useState(real ? "" : RIDER.phone);
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [forgot, setForgot] = useState(false);
  const [asked, setAsked] = useState(false);
  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setProblem("");
    const err = await fn();
    setBusy(false);
    if (err) setProblem(err);
    return !err;
  }
  const needPhone = () => {
    if (phone.replace(/\D/g, "").length >= 9) return false;
    setProblem("Type your phone number first.");
    return true;
  };
  return (
    <div className="relative flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <WizardTop onClose={onBack} />
      <div className="min-h-0 flex-1 animate-[ride-in_.25s_ease-out] overflow-y-auto px-5 pb-6 pt-3">
        <PhotoCard src="/ride/rider-helmet.jpg" position="object-[50%_30%]" tag="Good to see you again" />
        <h1 className="font-display mt-6 text-[1.7rem] font-semibold leading-tight tracking-[-0.02em]">Welcome back</h1>
        <p className="mt-1.5 text-[15px] text-r-fg/55">Log in with your phone number and password.</p>
        <div className="mt-5 space-y-4">
          <Field label="Phone number" value={phone} onChange={setPhone} type="tel" inputMode="tel" />
          <Field label="Password" value={pass} onChange={setPass} type="password" placeholder="••••••" hint="Signed up by Parcela? Use the password we sent by SMS." />
        </div>
        {problem && <p className="mt-4 text-[15px] text-rose-300">{problem}</p>}
        {onUseCode ? (
          <button
            type="button"
            onClick={() => {
              setProblem("");
              setAsked(false);
              setForgot(true);
            }}
            className="mx-auto mt-6 block text-[15px] font-semibold text-leaf"
          >
            Forgot your password?
          </button>
        ) : (
          <button type="button" onClick={() => setPass("839201")} className="mx-auto mt-6 block text-sm text-r-fg/40 underline">
            Fill in a sample password
          </button>
        )}
      </div>
      <div className="shrink-0 space-y-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <BigButton onClick={() => (onLogin ? run(() => onLogin(phone, pass)) : onNext())} disabled={pass.length < 4 || busy}>
          {busy ? "Logging in…" : "Log in"}
        </BigButton>
        <p className="text-center text-[14px] text-r-fg/55">
          New to Parcela?{" "}
          <button type="button" onClick={onSignUp} className="font-semibold text-leaf">
            Become a rider
          </button>
        </p>
      </div>

      {onUseCode && (
        <Sheet open={forgot} onClose={() => !busy && setForgot(false)} title={asked ? "Request sent" : "Forgot your password?"}>
          {asked ? (
            <div className="pb-2">
              <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-leaf/15 text-leaf">
                <CheckCircle2 className="size-8" />
              </span>
              <p className="mt-4 text-center text-[15px] text-r-fg/75">
                Parcela will reset your password and text or call you with a new one. Log in with it, then choose your own.
              </p>
              <BigButton onClick={() => setForgot(false)} className="mt-6">
                OK
              </BigButton>
            </div>
          ) : (
            <div className="pb-2">
              <p className="text-[15px] text-r-fg/60">Enter your phone number and choose how to get back in.</p>
              <div className="mt-4">
                <Field label="Phone number" value={phone} onChange={setPhone} type="tel" inputMode="tel" />
              </div>
              {problem && <p className="mt-3 text-[14px] text-rose-300">{problem}</p>}
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (needPhone()) return;
                  if (await run(() => onUseCode(phone))) setForgot(false);
                }}
                className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-5 animate-spin" /> : null} Text me a code
              </button>
              {onAskReset && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (needPhone()) return;
                    if (await run(() => onAskReset(phone))) setAsked(true);
                  }}
                  className="mt-3 flex h-14 w-full items-center justify-center rounded-full text-[16px] font-semibold text-leaf ring-1 ring-leaf/40 disabled:opacity-50"
                >
                  Ask Parcela to reset it
                </button>
              )}
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}

export function NewPassword({
  onDone,
  onSave,
  intro = "The password from the SMS works only once. Choose your own to keep your wallet safe.",
}: {
  onDone: () => void;
  /** Real app: save it; return an error message, or nothing. */
  onSave?: (password: string) => Promise<string | void>;
  intro?: string;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const long = a.length >= 6;
  const same = a.length > 0 && a === b;
  async function save() {
    if (!onSave) return onDone();
    setBusy(true);
    setProblem("");
    const err = await onSave(a);
    setBusy(false);
    if (err) setProblem(err);
  }
  return (
    <Screen title="Choose your password" footer={<BigButton onClick={save} disabled={!long || !same || busy}>{busy ? "Saving…" : "Save password"}</BigButton>}>
      <p className="text-[17px] text-r-fg/65">{intro}</p>
      {problem && <p className="mt-3 text-[15px] text-rose-300">{problem}</p>}
      <div className="mt-6 space-y-5">
        <Field label="New password" value={a} onChange={setA} type="password" />
        <Field label="Type it again" value={b} onChange={setB} type="password" />
      </div>
      <ul className="mt-5 space-y-2 text-[15px]">
        {[
          [long, "At least 6 characters"],
          [same, "Both passwords match"],
        ].map(([ok, text]) => (
          <li key={String(text)} className={cn("flex items-center gap-2", ok ? "text-leaf" : "text-r-fg/45")}>
            <CheckCircle2 className="size-5" /> {text}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => { setA("kojo2026"); setB("kojo2026"); }} className="mx-auto mt-8 block text-sm text-r-fg/40 underline">
        Fill in a sample password
      </button>
    </Screen>
  );
}

