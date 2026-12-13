"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Bus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  MessageCircle,
  Package,
  Store,
  UserRound,
} from "lucide-react";
import { CITIES, SIZES, estimate, type SizeId } from "@/components/home/PricingSection";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

const OTHER_CITY = "Other (tell us in the address)";
const CITY_OPTIONS = [...CITIES.map((c) => c.name), OTHER_CITY];

const STEPS = [
  { title: "Pick up", hint: "Where should the rider collect the parcel?", icon: Store },
  { title: "Deliver to", hint: "Who is receiving it, and where?", icon: UserRound },
  { title: "Parcel", hint: "What are we delivering?", icon: Package },
  { title: "Review", hint: "Check the details, then send.", icon: ClipboardCheck },
] as const;

type Values = {
  business: string;
  contactPhone: string;
  fromCity: string;
  pickupAddress: string;
  customerName: string;
  customerPhone: string;
  toCity: string;
  deliveryAddress: string;
  item: string;
  size: SizeId;
  notes: string;
};

type FieldKey = Exclude<keyof Values, "size">;

/** Required fields per step (steps 0–2); review has none. */
const REQUIRED: FieldKey[][] = [
  ["business", "contactPhone", "pickupAddress"],
  ["customerName", "customerPhone", "deliveryAddress"],
  ["item"],
  [],
];

const PHONE_FIELDS: FieldKey[] = ["contactPhone", "customerPhone"];
const isPhone = (v: string) => /^[+0-9 ]{9,16}$/.test(v.trim());

const inputClass =
  "font-body h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-forest focus:ring-2 focus:ring-forest/15";

function Field({
  label,
  error,
  children,
  className,
}: {
  label: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="font-body text-[13px] font-medium text-ink">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error && <span className="font-body mt-1.5 block text-xs text-danger">{error}</span>}
    </label>
  );
}

/**
 * Booking wizard: four short steps with a progress bar, Back / Continue, and
 * a review screen. Nothing is stored yet: sending opens WhatsApp with the
 * order filled in (moving to the dashboard is DEL-01 in IMPLEMENTATION_TASKS.md).
 */
export function BookingForm() {
  const params = useSearchParams();
  const pick = (key: string, fallback: string) =>
    CITY_OPTIONS.includes(params.get(key) ?? "") ? params.get(key)! : fallback;
  const initialFrom = pick("from", "Accra");

  const [values, setValues] = useState<Values>({
    business: "",
    contactPhone: "",
    fromCity: initialFrom,
    pickupAddress: "",
    customerName: "",
    customerPhone: "",
    toCity: pick("to", initialFrom),
    deliveryAddress: "",
    item: "",
    size: SIZES.some((s) => s.id === params.get("size")) ? (params.get("size") as SizeId) : "small",
    notes: "",
  });
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [sentLink, setSentLink] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const quote = useMemo(
    () => estimate(values.fromCity, values.toCity, values.size),
    [values.fromCity, values.toCity, values.size],
  );
  const sizeLabel = SIZES.find((s) => s.id === values.size)?.label ?? values.size;

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  function errorFor(key: FieldKey): string | undefined {
    if (!showErrors || !REQUIRED[step].includes(key)) return undefined;
    const value = values[key].trim();
    if (!value) return "Please fill this in.";
    if (PHONE_FIELDS.includes(key) && !isPhone(value)) return "Enter a phone number, e.g. 024 123 4567.";
    return undefined;
  }

  const stepIsValid = (index: number) =>
    REQUIRED[index].every((key) => {
      const value = values[key].trim();
      return value && (!PHONE_FIELDS.includes(key) || isPhone(value));
    });

  function goTo(index: number) {
    setShowErrors(false);
    setStep(index);
    // Keep the top of the card in view when the step changes (matters on phones).
    requestAnimationFrame(() => {
      const top = cardRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 80) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function next() {
    if (!stepIsValid(step)) {
      setShowErrors(true);
      return;
    }
    goTo(step + 1);
  }

  function send() {
    const v = values;
    const lines = [
      "*New delivery booking*",
      "",
      `*Business:* ${v.business.trim()}, ${v.contactPhone.trim()}`,
      "",
      `*Pick up:* ${v.fromCity}`,
      v.pickupAddress.trim(),
      "",
      `*Deliver to:* ${v.customerName.trim()}, ${v.customerPhone.trim()}`,
      v.toCity,
      v.deliveryAddress.trim(),
      "",
      `*Parcel:* ${v.item.trim()} (${sizeLabel})`,
      quote ? `Website estimate: GH₵ ${quote.low}–${quote.high}` : "",
      v.notes.trim() ? `\nNote for the rider: ${v.notes.trim()}` : "",
    ];
    const link = whatsappLink(lines.filter((line, i, all) => line !== "" || all[i - 1] !== "").join("\n"));
    setSentLink(link);
    const opened = window.open(link, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = link;
  }

  function reset() {
    setValues((v) => ({ ...v, customerName: "", customerPhone: "", deliveryAddress: "", item: "", notes: "" }));
    setSentLink(null);
    goTo(1); // business and pickup are usually the same next time
  }

  if (sentLink) {
    return (
      <div className="mx-auto max-w-2xl rounded-[1.5rem] bg-white p-8 text-center shadow-[0_24px_60px_rgb(19_63_62/0.12)] sm:p-12">
        <CheckCircle2 className="mx-auto size-14 text-forest" strokeWidth={1.75} />
        <h2 className="font-display mt-5 text-2xl font-medium text-ink">Almost done: press send in WhatsApp</h2>
        <p className="font-body mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
          We opened WhatsApp with your order filled in. Send the message and our team will confirm
          the price and pickup time.
        </p>
        <div className="mt-8 grid gap-3 sm:flex sm:justify-center">
          <a
            href={sentLink}
            target="_blank"
            rel="noopener noreferrer"
            className="font-display inline-flex h-12 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white transition-colors hover:bg-ink"
          >
            <MessageCircle className="size-4" strokeWidth={2.25} />
            Open WhatsApp again
          </a>
          <button
            type="button"
            onClick={reset}
            className="font-display inline-flex h-12 items-center justify-center rounded-full border border-slate-900/12 px-6 text-sm font-semibold text-ink transition-colors hover:border-forest/40"
          >
            Book another delivery
          </button>
        </div>
      </div>
    );
  }

  const current = STEPS[step];
  const isReview = step === STEPS.length - 1;
  const input = (key: FieldKey) => ({
    value: values[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    "aria-invalid": Boolean(errorFor(key)) || undefined,
    className: cn(inputClass, errorFor(key) ? "border-danger" : "border-slate-900/12"),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <div
        ref={cardRef}
        className="scroll-mt-24 overflow-hidden rounded-[1.5rem] bg-white shadow-[0_24px_60px_rgb(19_63_62/0.12)]"
      >
        {/* Progress: labelled steps on wider screens, compact bar on phones */}
        <div className="border-b border-slate-900/8 px-5 pb-5 pt-6 sm:px-8">
          <div className="flex items-center justify-between sm:hidden">
            <p className="font-body text-xs font-semibold uppercase tracking-[0.12em] text-forest">
              Step {step + 1} of {STEPS.length}
            </p>
            <p className="font-body text-xs text-muted">{current.title}</p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-mint sm:hidden">
            <div
              className="h-full rounded-full bg-forest transition-[width] duration-500"
              style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            />
          </div>

          <ol className="hidden items-center sm:flex">
            {STEPS.map((s, index) => {
              const done = index < step;
              const active = index === step;
              return (
                <li key={s.title} className={cn("flex items-center", index < STEPS.length - 1 && "flex-1")}>
                  <button
                    type="button"
                    onClick={() => index < step && goTo(index)}
                    disabled={index > step}
                    className="flex items-center gap-2.5 disabled:cursor-default"
                    aria-current={active ? "step" : undefined}
                  >
                    <span
                      className={cn(
                        "font-display flex size-8 items-center justify-center rounded-full text-sm transition-colors",
                        done && "bg-forest text-white",
                        active && "bg-ink text-leaf",
                        !done && !active && "bg-mint text-forest/60",
                      )}
                    >
                      {done ? <Check className="size-4" strokeWidth={2.5} /> : index + 1}
                    </span>
                    <span
                      className={cn(
                        "font-display text-sm",
                        active ? "font-medium text-ink" : done ? "text-ink/70" : "text-ink/40",
                      )}
                    >
                      {s.title}
                    </span>
                  </button>
                  {index < STEPS.length - 1 && (
                    <span className="mx-3 h-px flex-1 bg-slate-900/10">
                      <span
                        className={cn("block h-full bg-forest transition-[width] duration-500", done ? "w-full" : "w-0")}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div key={step} className="menu-item-in px-5 py-7 sm:px-8 sm:py-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-mint text-forest">
              <current.icon className="size-5" strokeWidth={2} />
            </span>
            <div>
              <h2 className="font-display text-xl font-medium text-ink">{current.title}</h2>
              <p className="font-body text-sm text-muted">{current.hint}</p>
            </div>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {step === 0 && (
              <>
                <Field label="Business name" error={errorFor("business")} className="sm:col-span-2">
                  <input {...input("business")} autoComplete="organization" placeholder="e.g. Ama's Boutique" />
                </Field>
                <Field label="Your phone" error={errorFor("contactPhone")}>
                  <input {...input("contactPhone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="024 123 4567" />
                </Field>
                <Field label="City">
                  <select
                    value={values.fromCity}
                    onChange={(e) => set("fromCity", e.target.value)}
                    className={cn(inputClass, "border-slate-900/12")}
                  >
                    {CITY_OPTIONS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Pickup address or landmark" error={errorFor("pickupAddress")} className="sm:col-span-2">
                  <input {...input("pickupAddress")} placeholder="Shop, street, area" />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <Field label="Customer's name" error={errorFor("customerName")}>
                  <input {...input("customerName")} />
                </Field>
                <Field label="Customer's phone" error={errorFor("customerPhone")}>
                  <input {...input("customerPhone")} type="tel" inputMode="tel" placeholder="024 123 4567" />
                </Field>
                <Field label="City">
                  <select
                    value={values.toCity}
                    onChange={(e) => set("toCity", e.target.value)}
                    className={cn(inputClass, "border-slate-900/12")}
                  >
                    {CITY_OPTIONS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Delivery address or landmark" error={errorFor("deliveryAddress")}>
                  <input {...input("deliveryAddress")} placeholder="House, street, area" />
                </Field>
              </>
            )}

            {step === 2 && (
              <>
                <Field label="What is being delivered?" error={errorFor("item")} className="sm:col-span-2">
                  <input {...input("item")} placeholder="e.g. 2 dresses" />
                </Field>
                <div className="sm:col-span-2">
                  <span className="font-body text-[13px] font-medium text-ink">Size</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {SIZES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => set("size", s.id)}
                        aria-pressed={values.size === s.id}
                        className={cn(
                          "rounded-xl border px-2 py-3 text-center transition-colors",
                          values.size === s.id
                            ? "border-forest bg-forest text-white"
                            : "border-slate-900/12 text-ink hover:border-forest/40",
                        )}
                      >
                        <span className="font-display block text-sm font-medium">{s.label}</span>
                        <span
                          className={cn(
                            "font-body mt-0.5 block text-[11px] leading-tight",
                            values.size === s.id ? "text-white/75" : "text-muted",
                          )}
                        >
                          {s.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Note for the rider (optional)" className="sm:col-span-2">
                  <textarea
                    value={values.notes}
                    onChange={(e) => set("notes", e.target.value)}
                    rows={2}
                    className={cn(inputClass, "h-auto border-slate-900/12 py-3")}
                    placeholder="Fragile items, gate code, best time to call…"
                  />
                </Field>
              </>
            )}

            {isReview && (
              <div className="space-y-3 sm:col-span-2">
                {[
                  {
                    title: "Pick up",
                    goto: 0,
                    lines: [`${values.business} · ${values.contactPhone}`, `${values.pickupAddress}, ${values.fromCity}`],
                  },
                  {
                    title: "Deliver to",
                    goto: 1,
                    lines: [`${values.customerName} · ${values.customerPhone}`, `${values.deliveryAddress}, ${values.toCity}`],
                  },
                  {
                    title: "Parcel",
                    goto: 2,
                    lines: [`${values.item} · ${sizeLabel}`, values.notes ? `Note: ${values.notes}` : ""],
                  },
                ].map((row) => (
                  <div key={row.title} className="flex gap-4 rounded-2xl bg-[#f3f8f2] p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-xs font-semibold uppercase tracking-[0.1em] text-forest">{row.title}</p>
                      {row.lines.filter(Boolean).map((line) => (
                        <p key={line} className="font-body mt-1 break-words text-sm text-ink">
                          {line}
                        </p>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => goTo(row.goto)}
                      className="font-body self-start text-sm font-medium text-forest underline-offset-4 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                ))}
                {quote && (
                  <div className="flex items-center justify-between rounded-2xl bg-ink px-4 py-4 text-white lg:hidden">
                    <span className="font-body text-xs text-white/60">Estimated price</span>
                    <span className="font-display text-xl font-medium text-leaf">
                      GH₵ {quote.low}–{quote.high}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Back / Continue */}
        <div className="flex items-center gap-3 border-t border-slate-900/8 px-5 py-5 sm:px-8">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              className="font-display inline-flex h-12 items-center justify-center gap-2 rounded-full border border-slate-900/12 px-5 text-sm font-semibold text-ink transition-colors hover:border-forest/40"
            >
              <ArrowLeft className="size-4" />
              Back
            </button>
          ) : (
            <span className="font-body hidden text-xs text-muted sm:block">Takes about a minute.</span>
          )}
          {isReview ? (
            <button
              type="button"
              onClick={send}
              className="font-display ml-auto inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white transition-colors hover:bg-ink sm:flex-none"
            >
              <MessageCircle className="size-4" strokeWidth={2.25} />
              Send on WhatsApp
            </button>
          ) : (
            <button
              type="button"
              onClick={next}
              className="font-display ml-auto inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white transition-colors hover:bg-ink sm:flex-none"
            >
              Continue
              <ArrowRight className="size-4" />
            </button>
          )}
        </div>
        {isReview && (
          <p className="font-body px-5 pb-5 text-center text-xs text-muted sm:px-8">
            WhatsApp opens with your order filled in, ready to send to Parcela ({WHATSAPP_DISPLAY}).
          </p>
        )}
      </div>

      {/* Desktop side panel: live estimate + what happens next */}
      <aside className="hidden space-y-4 lg:sticky lg:top-28 lg:block">
        <div className="rounded-[1.5rem] bg-ink p-6 text-white">
          <p className="font-body text-xs text-white/60">Estimated delivery price</p>
          {quote ? (
            <>
              <p className="font-display mt-2 text-[2rem] font-medium leading-none text-leaf">
                GH₵ {quote.low}
                <span className="text-white/40"> – </span>
                {quote.high}
              </p>
              <p className="font-body mt-3 flex items-center gap-2 text-xs text-white/60">
                {quote.sameCity ? (
                  <>
                    <Bike className="size-4 text-leaf" /> {values.fromCity}, by rider
                  </>
                ) : (
                  <>
                    <Bus className="size-4 text-leaf" /> {values.fromCity} to {values.toCity}, by bus
                  </>
                )}
              </p>
            </>
          ) : (
            <p className="font-body mt-2 text-sm text-white/75">We&apos;ll quote your route on WhatsApp.</p>
          )}
          <p className="font-body mt-4 border-t border-white/10 pt-4 text-xs leading-relaxed text-white/50">
            Estimate only. We confirm the exact price before pickup.
          </p>
        </div>

        <div className="rounded-[1.5rem] bg-mint p-6">
          <h3 className="font-display text-base font-medium text-ink">What happens next</h3>
          <ol className="font-body mt-4 space-y-3 text-sm text-ink/80">
            {[
              "WhatsApp opens with your order. Press send.",
              "We confirm the price and pickup time.",
              "A rider picks up and your customer gets a tracking code.",
            ].map((item, i) => (
              <li key={item} className="flex gap-3">
                <span className="font-display flex size-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs text-white">
                  {i + 1}
                </span>
                {item}
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}
