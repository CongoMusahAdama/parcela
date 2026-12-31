"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  HandCoins,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  RefreshCw,
  SearchX,
} from "lucide-react";
import { TrackStatusIllustration } from "@/components/track/TrackStatusIllustration";
import { AppShell } from "@/components/ui/AppShell";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";
import { fetchDeliveryTrack, normalizeDeliveryCode, type PublicDeliveryTrack } from "@/lib/delivery-tracking";
import { whatsappLink } from "@/lib/landing-contact";
import type { DeliveryStatus } from "@/lib/platform-api";
import { cn } from "@/lib/utils";

const STEPS: { status: DeliveryStatus; title: string; hint: string; icon: typeof Package }[] = [
  { status: "new", title: "Order received", hint: "The shop booked your delivery.", icon: Package },
  { status: "confirmed", title: "Confirmed", hint: "A rider is being sent to the shop.", icon: ClipboardCheck },
  { status: "picked_up", title: "On the way", hint: "Your rider has the parcel.", icon: Bike },
  { status: "delivered", title: "Delivered", hint: "The parcel reached you.", icon: PackageCheck },
];

const REFRESH_MS = 30_000;

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-GH", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
    : null;

const HEADLINE: Record<DeliveryStatus, string> = {
  new: "We have your order",
  confirmed: "A rider is on the way to the shop",
  picked_up: "Your parcel is on the way",
  delivered: "Delivered",
  cancelled: "This delivery was cancelled",
};

function Timeline({ data }: { data: PublicDeliveryTrack }) {
  const reachedAt = new Map(data.timeline.map((t) => [t.status, t.at]));
  const currentIndex = STEPS.findIndex((s) => s.status === data.status);
  return (
    <ol>
      {STEPS.map((step, index) => {
        const done = index <= currentIndex || reachedAt.has(step.status);
        const current = index === currentIndex && step.status !== "delivered";
        const Icon = step.icon;
        return (
          <li key={step.status} className="relative flex gap-3.5 pb-6 last:pb-0">
            {index < STEPS.length - 1 && (
              <span
                className={cn(
                  "absolute left-[17px] top-9 h-[calc(100%-2.25rem)] w-0.5",
                  index < currentIndex ? "bg-primary" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full",
                current ? "bg-ink text-leaf ring-4 ring-leaf/30" : done ? "bg-primary text-white" : "bg-mint text-primary/45",
              )}
            >
              {done && !current ? <CheckCircle2 className="size-[18px]" /> : <Icon className="size-[18px]" />}
            </span>
            <div className="min-w-0 pt-1">
              <p className={cn("font-display text-[15px] font-semibold", done ? "text-foreground" : "text-foreground/40")}>
                {step.title}
                {current && (
                  <span className="font-body ml-2 rounded-full bg-leaf/30 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-primary">
                    Now
                  </span>
                )}
              </p>
              <p className={cn("font-body mt-0.5 text-sm", done ? "text-muted" : "text-foreground/35")}>
                {step.status === "picked_up" && data.riderFirstName && done ? `${data.riderFirstName} has your parcel.` : step.hint}
              </p>
              {done && reachedAt.get(step.status) && (
                <p className="font-body mt-0.5 text-xs text-foreground/45">{when(reachedAt.get(step.status))}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** How the delivery fee is paid: a Pay now button when there is a link. */
function Payment({ data }: { data: PublicDeliveryTrack }) {
  if (data.status === "cancelled") return null;
  const what = data.goodsAmount ? "Goods + delivery" : "Delivery fee";
  const whatLower = data.goodsAmount ? "goods and delivery" : "delivery fee";
  if (data.paidToBusiness) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-mint px-4 py-3.5">
        <CheckCircle2 className="size-5 shrink-0 text-primary" />
        <p className="font-body text-sm font-medium text-foreground">
          Paid to {data.businessName}. Don&apos;t pay the rider anything.
        </p>
      </div>
    );
  }
  if (data.paid) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-mint px-4 py-3.5">
        <CheckCircle2 className="size-5 shrink-0 text-primary" />
        <p className="font-body text-sm font-medium text-foreground">{what} paid{data.price ? `: GH₵ ${data.price}` : ""}. Thank you.</p>
      </div>
    );
  }
  if (data.payLink) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-4">
        <p className="font-display text-[15px] font-semibold text-foreground">
          {what}{data.price ? `: GH₵ ${data.price}` : ""}
        </p>
        {data.goodsAmount ? (
          <p className="font-body text-xs text-muted">Includes GH₵ {data.goodsAmount} for your goods.</p>
        ) : null}
        <p className="font-body mt-0.5 text-sm text-muted">Pay securely with MoMo or card.</p>
        <a
          href={data.payLink}
          target="_blank"
          rel="noopener noreferrer"
          className="font-display mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white"
        >
          <CreditCard className="size-4" /> Pay now
        </a>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5">
      {data.payChoice !== "on-delivery" ? (
        <CreditCard className="mt-0.5 size-5 shrink-0 text-primary" />
      ) : (
        <HandCoins className="mt-0.5 size-5 shrink-0 text-primary" />
      )}
      <p className="font-body text-sm text-muted">
        {data.payChoice !== "on-delivery"
          ? "We'll text you a link to pay online once the price is confirmed. You can also pay here. Don't pay the rider."
          : `Pay the ${whatLower}${data.price ? ` (GH₵ ${data.price})` : ""} when your parcel arrives, as agreed with Parcela.`}
      </p>
    </div>
  );
}

/**
 * The customer's delivery tracker, in the same app style as /track: what is
 * happening now, every step with its time, and paying the delivery fee.
 */
export function DeliveryTrackApp({ code }: { code: string }) {
  const normalized = normalizeDeliveryCode(code);
  const [data, setData] = useState<PublicDeliveryTrack | null>(null);
  const [state, setState] = useState<"loading" | "found" | "missing" | "error">("loading");

  const load = useCallback(
    async (quiet = false) => {
      if (!normalized) return setState("missing");
      if (!quiet) setState("loading");
      try {
        setData(await fetchDeliveryTrack(normalized));
        setState("found");
      } catch (err) {
        if (!quiet) setState(err instanceof ApiError && err.status === 404 ? "missing" : "error");
      }
    },
    [normalized],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const help = whatsappLink(`Hello Parcela, I have a question about delivery ${normalized ?? code}.`);
  const finished = data?.status === "delivered" || data?.status === "cancelled";

  return (
    <AppShell
      footer={
        <Button href="/track" fullWidth size="md" variant="outline" className="!min-h-11 !rounded-xl !text-sm">
          Track another delivery
        </Button>
      }
    >
      <header className="z-10 shrink-0 border-b border-border bg-surface px-4 pb-4 pt-2 sm:px-5">
        <Link href="/track" className="font-display mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
          <ArrowLeft className="size-4" />
          Back
        </Link>
        <TrackStatusIllustration />
        <div className="mt-2.5">
          <span className="font-display inline-block rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            {normalized ?? code.toUpperCase()}
          </span>
          <h1 className="font-display mt-1.5 text-xl font-bold tracking-tight text-foreground">
            {state === "found" && data
              ? data.status === "new" && data.sentToParcela === false
                ? `${data.businessName} is packing your order`
                : HEADLINE[data.status]
              : state === "loading"
                ? "Finding your delivery…"
                : "Delivery not found"}
          </h1>
          {state === "found" && data && (
            <p className="font-body mt-1 text-sm leading-snug text-muted">
              From <b className="font-semibold text-foreground">{data.businessName}</b> to {data.customerFirstName}, {data.city}
            </p>
          )}
        </div>
      </header>

      <section className="mobile-scroll min-h-0 flex-1 space-y-4 bg-background px-4 pb-6 pt-4 sm:px-5">
        {state === "loading" && (
          <p className="font-body flex items-center gap-2 py-6 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" /> Looking up {normalized}…
          </p>
        )}

        {(state === "missing" || state === "error") && (
          <div className="flex items-start gap-2.5 rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-3">
            <SearchX className="mt-0.5 size-4 shrink-0 text-danger" />
            <div>
              <p className="font-body text-sm text-danger">
                {state === "missing"
                  ? "We couldn't find that tracking code. Check the code in your SMS and try again."
                  : "We couldn't load this delivery. Check your connection."}
              </p>
              {state === "error" && (
                <button type="button" onClick={() => void load()} className="font-display mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                  <RefreshCw className="size-3.5" /> Try again
                </button>
              )}
            </div>
          </div>
        )}

        {state === "found" && data && (
          <>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5">
              <p className="font-body flex min-w-0 items-center gap-1.5 text-sm text-foreground">
                <Package className="size-4 shrink-0 text-primary" />
                <span className="truncate">{data.item}</span>
              </p>
              <p className="font-body flex shrink-0 items-center gap-1.5 text-sm text-muted">
                <MapPin className="size-4 text-primary" /> {data.pickupArea} → {data.dropoffArea}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4">
              {data.status === "cancelled" ? (
                <p className="font-body text-sm text-muted">
                  This delivery was cancelled. If that&apos;s a surprise, contact {data.businessName} or message Parcela on WhatsApp.
                </p>
              ) : (
                <Timeline data={data} />
              )}
            </div>

            <Payment data={data} />

            <a
              href={help}
              target="_blank"
              rel="noopener noreferrer"
              className="font-body flex items-center justify-center gap-2 py-1 text-sm font-medium text-primary"
            >
              <MessageCircle className="size-4" /> Need help? Message Parcela on WhatsApp
            </a>

            {!finished && (
              <p className="font-body flex items-center justify-center gap-1.5 text-xs text-muted">
                <RefreshCw className="size-3" /> Updates by itself every 30 seconds
              </p>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}
