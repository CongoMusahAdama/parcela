"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { LandingFooter } from "@/components/home/LandingFooter";
import { LandingNavbar } from "@/components/home/LandingNavbar";
import { ApiError } from "@/lib/api-client";
import {
  DELIVERY_TRACK_PATH,
  fetchDeliveryTrack,
  normalizeDeliveryCode,
  type PublicDeliveryTrack,
} from "@/lib/delivery-tracking";
import { BOOKING_PATH, WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import type { DeliveryStatus } from "@/lib/platform-api";
import { cn } from "@/lib/utils";

const STEPS: { status: DeliveryStatus; title: string; hint: string; icon: typeof Package }[] = [
  { status: "new", title: "Order received", hint: "The shop booked your delivery.", icon: Package },
  { status: "confirmed", title: "Confirmed", hint: "A rider is being sent to the shop.", icon: ClipboardCheck },
  { status: "picked_up", title: "On the way", hint: "Your rider has the parcel.", icon: Bike },
  { status: "delivered", title: "Delivered", hint: "The parcel reached its destination.", icon: PackageCheck },
];

const REFRESH_MS = 30_000;

function when(iso?: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-GH", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function CodeForm({ initial = "", compact = false }: { initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = normalizeDeliveryCode(value);
    if (!code) {
      setError("Tracking codes look like PD-7K3QX2. Check the SMS from Parcela.");
      return;
    }
    setError(null);
    router.push(`${DELIVERY_TRACK_PATH}/${code}`);
  }

  return (
    <form onSubmit={submit} className={cn("w-full", compact ? "max-w-md" : "max-w-xl")}>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Tracking code</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/50" />
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="PD-7K3QX2"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="font-display h-13 w-full rounded-full border border-white/15 bg-white/10 py-3.5 pl-11 pr-4 text-base uppercase tracking-[0.12em] text-white outline-none placeholder:text-white/35 focus:border-leaf focus:ring-2 focus:ring-leaf/25"
          />
        </label>
        <button
          type="submit"
          className="font-display inline-flex h-13 items-center justify-center gap-2 rounded-full bg-leaf px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-[#9be88f]"
        >
          Track
          <ArrowRight className="size-4" />
        </button>
      </div>
      {error && <p className="font-body mt-2.5 text-sm text-[#ffb4a8]">{error}</p>}
    </form>
  );
}

function Timeline({ data }: { data: PublicDeliveryTrack }) {
  const reachedAt = new Map(data.timeline.map((t) => [t.status, t.at]));
  const cancelled = data.status === "cancelled";
  const currentIndex = STEPS.findIndex((s) => s.status === data.status);

  return (
    <ol className="relative">
      {STEPS.map((step, index) => {
        const done = !cancelled && (index <= currentIndex || reachedAt.has(step.status));
        const current = !cancelled && index === currentIndex;
        const Icon = step.icon;
        return (
          <li key={step.status} className="relative flex gap-4 pb-7 last:pb-0">
            {index < STEPS.length - 1 && (
              <span
                className={cn(
                  "absolute left-[19px] top-10 h-[calc(100%-2.5rem)] w-0.5",
                  !cancelled && index < currentIndex ? "bg-forest" : "bg-slate-900/10",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full",
                current && step.status !== "delivered" && "bg-ink text-leaf ring-4 ring-leaf/30",
                done && !(current && step.status !== "delivered") && "bg-forest text-white",
                !done && "bg-mint text-forest/45",
              )}
            >
              {done && !current ? <CheckCircle2 className="size-5" /> : <Icon className="size-5" />}
            </span>
            <div className="min-w-0 pt-1.5">
              <p className={cn("font-display text-base", done ? "font-medium text-ink" : "text-ink/45")}>
                {step.title}
                {current && step.status !== "delivered" && (
                  <span className="font-body ml-2 rounded-full bg-leaf/30 px-2 py-0.5 align-middle text-[11px] font-semibold text-forest">
                    Now
                  </span>
                )}
              </p>
              <p className={cn("font-body mt-0.5 text-sm", done ? "text-muted" : "text-ink/35")}>
                {step.status === "picked_up" && data.riderFirstName && done
                  ? `${data.riderFirstName} has your parcel.`
                  : step.hint}
              </p>
              {reachedAt.get(step.status) && done && (
                <p className="font-body mt-1 text-xs text-ink/45">{when(reachedAt.get(step.status))}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Customer tracking for Parcela deliveries. Without a code it shows the code
 * box; with one (/d/PD-XXXXXX, the link in the SMS) it shows the live status.
 */
export function DeliveryTrackPage({ code }: { code?: string }) {
  const normalized = code ? normalizeDeliveryCode(code) : null;
  const [data, setData] = useState<PublicDeliveryTrack | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "found" | "missing" | "error">(
    code ? "loading" : "idle",
  );

  const load = useCallback(
    async (quiet = false) => {
      if (!normalized) {
        if (code) setState("missing");
        return;
      }
      if (!quiet) setState("loading");
      try {
        setData(await fetchDeliveryTrack(normalized));
        setState("found");
      } catch (err) {
        if (!quiet) setState(err instanceof ApiError && err.status === 404 ? "missing" : "error");
      }
    },
    [normalized, code],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const talkHref = whatsappLink(
    normalized ? `Hello Parcela, I have a question about delivery ${normalized}.` : "Hello Parcela, I have a question about a delivery.",
  );
  const finished = data?.status === "delivered" || data?.status === "cancelled";

  return (
    <div className="landing-site min-h-dvh bg-[#f3f8f2] text-foreground">
      <LandingNavbar bookingHref={BOOKING_PATH} sectionBase="/" />

      <header className="bg-ink pb-28 pt-32 text-white sm:pt-36">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-leaf">
            Track a delivery
          </p>
          {state === "found" && data ? (
            <>
              <h1 className="font-display mt-4 text-[clamp(2rem,4.4vw,3rem)] font-medium leading-[1.1] tracking-[-0.02em]">
                {data.status === "delivered"
                  ? "Delivered"
                  : data.status === "cancelled"
                    ? "This delivery was cancelled"
                    : data.status === "picked_up"
                      ? "Your parcel is on the way"
                      : "We have your order"}
              </h1>
              <p className="font-body mt-3 text-sm text-white/70 sm:text-base">
                From <b className="font-semibold text-white">{data.businessName}</b> to{" "}
                {data.customerFirstName}, {data.city}
              </p>
            </>
          ) : (
            <>
              <h1 className="font-display mt-4 text-[clamp(2rem,4.4vw,3rem)] font-medium leading-[1.1] tracking-[-0.02em]">
                Where is my parcel?
              </h1>
              <p className="font-body mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                Enter the tracking code from the Parcela SMS. It looks like PD-7K3QX2.
              </p>
              <div className="mt-7">
                <CodeForm initial={code ?? ""} />
              </div>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto -mt-16 max-w-3xl px-4 pb-20 sm:px-8">
        <div className="rounded-[1.5rem] bg-white p-6 shadow-[0_24px_60px_rgb(19_63_62/0.12)] sm:p-9">
          {state === "loading" && (
            <p className="font-body flex items-center gap-2 py-8 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Looking up {normalized}…
            </p>
          )}

          {state === "idle" && (
            <div className="grid gap-5 sm:grid-cols-3">
              {[
                { icon: Package, text: "The shop books your delivery and you get an SMS with a code." },
                { icon: Bike, text: "A Parcela rider picks it up and brings it to you." },
                { icon: MapPin, text: "Follow every step here until it reaches your door." },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex gap-3 sm:flex-col">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mint text-forest">
                    <Icon className="size-5" />
                  </span>
                  <p className="font-body text-sm leading-relaxed text-muted">{text}</p>
                </div>
              ))}
            </div>
          )}

          {(state === "missing" || state === "error") && (
            <div className="py-4 text-center">
              <XCircle className="mx-auto size-10 text-danger/70" />
              <p className="font-display mt-3 text-lg font-medium text-ink">
                {state === "missing" ? "We couldn't find that code" : "We couldn't load this delivery"}
              </p>
              <p className="font-body mx-auto mt-1.5 max-w-sm text-sm text-muted">
                {state === "missing"
                  ? "Check the code in your SMS and try again, or message us on WhatsApp."
                  : "Check your connection and try again."}
              </p>
              {state === "error" && (
                <button
                  type="button"
                  onClick={() => void load()}
                  className="font-display mt-4 inline-flex items-center gap-2 rounded-full border border-slate-900/12 px-5 py-2.5 text-sm font-semibold text-ink"
                >
                  <RefreshCw className="size-4" /> Try again
                </button>
              )}
            </div>
          )}

          {state === "found" && data && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/8 pb-5">
                <div>
                  <p className="font-body text-xs font-semibold uppercase tracking-[0.12em] text-forest">
                    Tracking code
                  </p>
                  <p className="font-display mt-1 text-2xl font-medium tracking-[0.08em] text-ink">
                    {data.reference}
                  </p>
                </div>
                <div className="font-body text-right text-sm text-muted">
                  <p className="flex items-center justify-end gap-1.5">
                    <Package className="size-4 text-forest" /> {data.item}
                  </p>
                  <p className="mt-1 flex items-center justify-end gap-1.5">
                    <MapPin className="size-4 text-forest" /> {data.pickupArea} → {data.dropoffArea}
                  </p>
                </div>
              </div>

              <div className="mt-7">
                {data.status === "cancelled" ? (
                  <div className="rounded-2xl bg-[#fdf1ee] p-5">
                    <p className="font-display text-base font-medium text-ink">Cancelled</p>
                    <p className="font-body mt-1 text-sm text-muted">
                      This delivery was cancelled. If that&apos;s a surprise, contact {data.businessName} or
                      message Parcela on WhatsApp.
                    </p>
                  </div>
                ) : (
                  <Timeline data={data} />
                )}
              </div>

              {!finished && (
                <p className="font-body mt-7 flex items-center gap-2 border-t border-slate-900/8 pt-5 text-xs text-muted">
                  <RefreshCw className="size-3.5" /> This page updates by itself every 30 seconds.
                </p>
              )}
            </>
          )}
        </div>

        {state === "found" && (
          <div className="mt-6 flex flex-col items-start gap-3 rounded-[1.5rem] bg-ink p-6 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-base font-medium">Track another delivery</p>
              <p className="font-body mt-0.5 text-xs text-white/60">Enter a different code.</p>
            </div>
            <CodeForm compact />
          </div>
        )}
      </main>

      <LandingFooter bookingHref={BOOKING_PATH} talkHref={talkHref} whatsappDisplay={WHATSAPP_DISPLAY} />
    </div>
  );
}
