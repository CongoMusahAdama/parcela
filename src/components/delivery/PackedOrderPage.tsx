"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Bike, CheckCircle2, Loader2, Package } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { fetchPackingOrder, markOrderPacked, type PackingOrder } from "@/lib/delivery-tracking";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";

/**
 * The business opens this from its order SMS. Riders aren't told about the order
 * until the business presses "Packed, call rider" here.
 */
export function PackedOrderPage({ token }: { token: string }) {
  const [order, setOrder] = useState<PackingOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchPackingOrder(token)
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiError ? e.message : "We couldn't open this link."));
  }, [token]);

  async function packed() {
    setSending(true);
    setError(null);
    try {
      setOrder(await markOrderPacked(token));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We couldn't call a rider. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const finished = order && (order.status === "delivered" || order.status === "cancelled" || order.status === "picked_up");
  const hub = order?.pickupPoint;
  const hubText = hub ? [hub.area, hub.address].filter(Boolean).join(", ") + (hub.phone ? ` (${hub.phone})` : "") : "";

  return (
    <div className="landing-site flex min-h-dvh flex-col items-center bg-[#f3f8f2] px-4 py-10 text-foreground">
      <div className="flex items-center gap-2">
        <Image src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-lg" />
        <span className="text-lg font-semibold text-[#123c35]">Parcela</span>
      </div>

      <main className="mt-6 w-full max-w-md rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        {!order && !error && (
          <div className="flex justify-center py-12 text-[#123c35]/60">
            <Loader2 className="size-6 animate-spin" aria-label="Loading" />
          </div>
        )}

        {error && !order && <p className="py-8 text-center text-sm text-rose-700">{error}</p>}

        {order && (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#1f7a6c]">{order.businessName}</p>
            <h1 className="mt-1 text-2xl font-semibold text-[#123c35]">Order {order.reference}</h1>
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#f3f8f2] p-4">
              <Package className="mt-0.5 size-5 shrink-0 text-[#1f7a6c]" />
              <p className="text-sm text-[#123c35]">
                <b className="font-semibold">{order.item}</b> for {order.customerFirstName}, {order.dropoffArea}
              </p>
            </div>

            {finished ? (
              <p className="mt-5 text-center text-sm text-[#123c35]/70">
                {order.status === "cancelled"
                  ? "This order was cancelled."
                  : order.status === "delivered"
                    ? "This order has been delivered."
                    : `${order.riderFirstName ?? "The rider"} has collected this order.`}
              </p>
            ) : order.holdFor === "at-pickup" && (order.packedAt || order.arrivedAt) ? (
              <div className="mt-6 py-2 text-center">
                <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
                <h2 className="mt-3 text-xl font-semibold text-[#123c35]">
                  {order.arrivedAt ? "We have it" : "Thanks, bring it over"}
                </h2>
                <p className="mt-2 text-sm text-[#123c35]/70">
                  {order.arrivedAt
                    ? `The parcel is at our pickup point. A rider takes it to ${order.customerFirstName} next.`
                    : `Bring the parcel to our pickup point${hubText ? `: ${hubText}` : ""}. Our team checks it in and a rider takes it from there.`}
                </p>
              </div>
            ) : order.packedAt ? (
              <div className="mt-6 py-2 text-center">
                <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
                <h2 className="mt-3 text-xl font-semibold text-[#123c35]">
                  {order.riderFirstName ? `${order.riderFirstName} is coming` : "Riders are on their way"}
                </h2>
                <p className="mt-2 text-sm text-[#123c35]/70">
                  {order.riderFirstName
                    ? `${order.riderFirstName} will collect the parcel.`
                    : "We've alerted Parcela riders near you. One will accept and come to collect it."}{" "}
                  Only hand it to the rider who tells you the pickup code from your SMS.
                </p>
              </div>
            ) : (
              <>
                <p className="mt-5 text-sm text-[#123c35]/75">
                  {order.holdFor === "at-pickup"
                    ? `Pack the parcel and bring it to our pickup point${hubText ? `: ${hubText}` : ""}. Press the button when it's packed and you're bringing it.`
                    : "When the parcel is packed and ready, press the button. We'll alert riders straight away."}
                </p>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void packed()}
                  className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#133f3e] text-base font-semibold text-white disabled:opacity-60"
                >
                  {sending ? <Loader2 className="size-5 animate-spin" /> : <Bike className="size-5" />}{" "}
                  {order.holdFor === "at-pickup" ? "Packed, bringing it" : "Packed, call rider"}
                </button>
                {order.paidToBusiness && (
                  <p className="mt-3 text-center text-xs text-[#123c35]/55">The customer already paid you. The rider collects no money.</p>
                )}
              </>
            )}
            {error && <p className="mt-3 text-center text-sm text-rose-700">{error}</p>}
          </>
        )}
      </main>

      <a href={whatsappLink("Hello Parcela, I need help with an order.")} className="mt-6 text-sm font-medium text-[#1f7a6c]">
        Need help? WhatsApp {WHATSAPP_DISPLAY}
      </a>
    </div>
  );
}
