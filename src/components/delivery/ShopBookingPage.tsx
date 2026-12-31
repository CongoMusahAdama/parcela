"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Bike, CheckCircle2, Loader2, MapPin, Store } from "lucide-react";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { estimate, isCity, SIZES, type SizeId } from "@/components/home/PricingSection";
import { hasTown, isListedTown, TownPicker } from "@/components/book/TownPicker";
import { HOME_RANGE, usePricing } from "@/lib/delivery-pricing";
import { apiFetch, ApiError } from "@/lib/api-client";
import { BOOKING_PATH, WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

/** paidToBusiness: the customer pays the shop for goods + delivery, not Parcela. */
type Shop = { slug: string; name: string; area: string; areas?: string[]; open: boolean; paidToBusiness?: boolean };
type Booked = { reference: string; trackUrl: string };

const PHONE = /^[+0-9 ]{9,16}$/;
const field =
  "font-body h-12 w-full rounded-xl border border-slate-900/10 bg-white px-4 text-base text-ink outline-none transition-colors focus:border-forest focus:ring-2 focus:ring-forest/15";
const label = "font-body mb-1.5 block text-sm font-medium text-ink";

/**
 * A shop's own "Deliver with Parcela" page (Instagram bio, WhatsApp chats).
 * The shop is the pickup; the customer says where it goes.
 */
export function ShopBookingPage({ slug }: { slug: string }) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [booked, setBooked] = useState<Booked | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    dropoffArea: "",
    dropoffAddress: "",
    item: "",
    size: "small" as SizeId,
    notes: "",
  });
  /** Which of the shop's pickup places, when it has more than one. */
  const [branch, setBranch] = useState<number | null>(null);
  const branches = shop?.areas?.length ? shop.areas : shop ? [shop.area] : [];
  const branchIndex = branches.length === 1 ? 0 : branch;
  const from = branchIndex === null ? null : (branches[branchIndex] ?? null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError(null);
  };

  useEffect(() => {
    let live = true;
    apiFetch<Shop>(`/deliveries/shop/${encodeURIComponent(slug)}`)
      .then((s) => {
        if (!live) return;
        setShop(s);
        setState("ready");
      })
      .catch((err) => live && setState(err instanceof ApiError && err.status === 404 ? "missing" : "error"));
    return () => {
      live = false;
    };
  }, [slug]);

  const pricing = usePricing();
  const price = useMemo(
    () => (from && isListedTown(form.dropoffArea) ? estimate(from, form.dropoffArea, form.size, pricing) : null),
    [from, form.dropoffArea, form.size, pricing],
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem =
      form.customerName.trim().length < 2
        ? "Add your name."
        : !PHONE.test(form.customerPhone.trim())
          ? "Add your phone number. We text you the tracking link."
          : !from
            ? "Choose the branch you bought from."
            : !hasTown(form.dropoffArea)
            ? "Choose your city and town. If it is not listed, choose Other and type it."
            : form.dropoffAddress.trim().length < 2
              ? "Add your address or a landmark, so the rider finds you."
              : form.item.trim().length < 2
                ? "Say what you bought, e.g. “2 dresses”."
                : null;
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    try {
      const res = await apiFetch<Booked>(`/deliveries/shop/${encodeURIComponent(slug)}`, {
        method: "POST",
        body: JSON.stringify({
          customerName: form.customerName.trim(),
          customerPhone: form.customerPhone.trim(),
          dropoffArea: form.dropoffArea.trim(),
          dropoffAddress: form.dropoffAddress.trim(),
          item: form.item.trim(),
          size: form.size,
          notes: form.notes.trim() || undefined,
          pickupPoint: branches.length > 1 ? branchIndex : undefined,
          estimateLow: price?.low,
          estimateHigh: price?.high,
        }),
      });
      setBooked(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not go through. Try again.");
    } finally {
      setSending(false);
    }
  }

  const trackPath = booked ? `/d/${booked.reference}` : "";

  return (
    <div className="landing-site min-h-dvh bg-[#f3f8f2] text-foreground">
      <LandingNavbar bookingHref={BOOKING_PATH} sectionBase="/" />

      <header className="bg-ink pb-24 pt-28 text-white sm:pb-28 sm:pt-36">
        <div className="mx-auto max-w-2xl px-5 sm:px-8">
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-leaf">Deliver with Parcela</p>
          <h1 className="font-display mt-3 text-[clamp(1.9rem,4.4vw,2.75rem)] font-medium leading-[1.1] tracking-[-0.02em]">
            {booked
              ? "Your delivery is booked"
              : state === "missing"
                ? "We couldn't find this shop"
                : shop
                  ? `Get your order from ${shop.name} delivered`
                  : "Get your order delivered"}
          </h1>
          {shop && !booked && (
            <p className="font-body mt-3 text-sm leading-relaxed text-white/70 sm:text-base">
              <Store className="mr-1.5 inline size-4 -translate-y-px text-leaf" />
              Picked up from {shop.name}
              {branches.length === 1 ? `, ${shop.area}.` : ". Choose the branch below."}
              {branches.every((a) => !isCity(a)) && ` A delivery within Sekondi-Takoradi costs GH₵ ${HOME_RANGE[0]} to ${HOME_RANGE[1]}.`}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto -mt-14 max-w-2xl px-4 pb-20 sm:px-8">
        <div className="rounded-[1.5rem] bg-white p-5 shadow-[0_24px_60px_rgb(19_63_62/0.12)] sm:p-8">
          {state === "loading" ? (
            <p className="font-body flex items-center gap-2 py-8 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </p>
          ) : state === "missing" || state === "error" ? (
            <div className="py-4">
              <p className="font-body text-sm leading-relaxed text-muted">
                {state === "missing"
                  ? "This link may be old or typed wrongly. Ask the shop for their Parcela link, or book a delivery yourself."
                  : "We couldn't load this page. Check your connection and try again."}
              </p>
              <Link
                href={BOOKING_PATH}
                className="font-display mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white"
              >
                Book a delivery <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : booked ? (
            <div className="py-2">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-mint text-forest">
                <CheckCircle2 className="size-6" />
              </span>
              <p className="font-body mt-4 text-sm text-muted">Your tracking code</p>
              <p className="font-display mt-1 text-3xl font-medium tracking-wide text-ink">{booked.reference}</p>
              <p className="font-body mt-3 text-sm leading-relaxed text-muted">
                We&apos;ve sent it to your phone by SMS. We&apos;ll confirm the price with you, then a rider picks it up
                from {shop?.name}. Follow every step on the tracking page.
              </p>
              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href={trackPath}
                  className="font-display inline-flex h-12 items-center justify-center gap-2 rounded-full bg-leaf px-6 text-sm font-semibold text-ink"
                >
                  Track my delivery <ArrowRight className="size-4" />
                </Link>
                <a
                  href={whatsappLink(`Hello Parcela, about my delivery ${booked.reference} from ${shop?.name ?? "a shop"}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-display inline-flex h-12 items-center justify-center rounded-full border border-slate-900/10 px-6 text-sm font-semibold text-ink"
                >
                  Message us on WhatsApp
                </a>
              </div>
            </div>
          ) : !shop?.open ? (
            <p className="font-body py-4 text-sm leading-relaxed text-muted">
              {shop?.name} isn&apos;t taking Parcela deliveries right now. Please ask the shop how to get your order.
            </p>
          ) : (
            <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={label}>Your name</span>
                  <input
                    value={form.customerName}
                    onChange={(e) => set("customerName", e.target.value)}
                    autoComplete="name"
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className={label}>Your phone</span>
                  <input
                    value={form.customerPhone}
                    onChange={(e) => set("customerPhone", e.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="024 000 0000"
                    className={field}
                  />
                </label>
                <TownPicker
                  label="Deliver to"
                  value={form.dropoffArea}
                  onChange={(v) => set("dropoffArea", v)}
                  from={from ?? undefined}
                  size={form.size}
                  pricing={pricing}
                  fieldClass={field}
                />
                <label className="block">
                  <span className={label}>Address or landmark</span>
                  <input
                    value={form.dropoffAddress}
                    onChange={(e) => set("dropoffAddress", e.target.value)}
                    autoComplete="street-address"
                    placeholder="e.g. blue gate near the church"
                    className={field}
                  />
                </label>
              </div>

              {branches.length > 1 && (
                <label className="block">
                  <span className={label}>Which branch did you buy from?</span>
                  <select
                    value={branch ?? ""}
                    onChange={(e) => {
                      setBranch(e.target.value === "" ? null : Number(e.target.value));
                      setError(null);
                    }}
                    className={cn(field, "appearance-none")}
                  >
                    <option value="">Choose the branch…</option>
                    {branches.map((area, i) => {
                      const before = branches.slice(0, i).filter((a) => a === area).length;
                      return (
                        <option key={i} value={i}>
                          {before > 0 ? `${area} (${before + 1})` : area}
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              <label className="block">
                <span className={label}>What did you buy?</span>
                <input
                  value={form.item}
                  onChange={(e) => set("item", e.target.value)}
                  placeholder="e.g. 2 dresses"
                  className={field}
                />
              </label>

              <fieldset>
                <legend className={label}>Parcel size</legend>
                <div className="grid grid-cols-3 gap-2">
                  {SIZES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => set("size", s.id)}
                      aria-pressed={form.size === s.id}
                      className={cn(
                        "rounded-xl border px-2 py-2.5 text-center transition-colors",
                        form.size === s.id
                          ? "border-forest bg-forest text-white"
                          : "border-slate-900/10 bg-white text-ink hover:border-forest/40",
                      )}
                    >
                      <span className="font-display block text-sm font-medium">{s.label}</span>
                      <span
                        className={cn(
                          "font-body mt-0.5 block text-[11px] leading-tight",
                          form.size === s.id ? "text-white/75" : "text-muted",
                        )}
                      >
                        {s.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className="block">
                <span className={label}>Note for the rider (optional)</span>
                <input
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="e.g. call when you arrive"
                  className={field}
                />
              </label>

              <div className="rounded-2xl bg-ink p-4 text-white">
                <p className="font-body flex items-center gap-2 text-xs text-white/60">
                  <Bike className="size-4 text-leaf" />
                  {price
                    ? `${from ?? shop.name} → ${form.dropoffArea}${price.km !== null && price.km >= 1 ? ` · about ${Math.round(price.km)} km` : ""}`
                    : hasTown(form.dropoffArea)
                      ? `${from ?? shop.name} → ${form.dropoffArea}`
                      : "Choose your area to see the price"}
                </p>
                <p className="font-display mt-1.5 text-2xl font-medium text-leaf">
                  {price ? (
                    <>
                      GH₵ {price.low}
                      {price.high > price.low && ` – ${price.high}`}
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5 text-base text-white/50">
                      <MapPin className="size-4" />
                      {hasTown(form.dropoffArea) || branches.some(isCity)
                        ? "We'll confirm the price before pickup"
                        : `GH₵ ${HOME_RANGE[0]} to ${HOME_RANGE[1]} in the city`}
                    </span>
                  )}
                </p>
                <p className="font-body mt-1 text-xs text-white/50">
                  {shop?.paidToBusiness
                    ? `You pay ${shop.name} for the goods and delivery. Never pay the rider.`
                    : "Estimate. We confirm the exact price before pickup. You pay Parcela by MoMo, never the rider."}
                </p>
              </div>

              {error && <p className="font-body rounded-xl bg-[#fde8e4] px-4 py-3 text-sm text-danger">{error}</p>}

              <button
                type="submit"
                disabled={sending}
                className="font-display inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-leaf py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f] disabled:opacity-60"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : null}
                Book my delivery
                {!sending && <ArrowRight className="size-4" />}
              </button>
            </form>
          )}
        </div>
      </main>

      <LandingFooter
        bookingHref={BOOKING_PATH}
        talkHref={whatsappLink(`Hello Parcela, I have a question about a delivery from ${shop?.name ?? "a shop"}.`)}
        whatsappDisplay={WHATSAPP_DISPLAY}
      />
    </div>
  );
}
