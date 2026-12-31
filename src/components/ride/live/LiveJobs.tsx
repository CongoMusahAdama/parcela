"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  Camera,
  AlertTriangle,
  Banknote,
  BellRing,
  CheckCircle2,
  ArrowLeft,
  ChevronRight,
  Crosshair,
  FileText,
  House,
  ListChecks,
  Loader2,
  LocateOff,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Power,
  RefreshCw,
  Search,
  Smartphone,
  Store,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { BoxesArt } from "@/components/ride/art";
import { Sheet } from "@/components/ride/ui";
import { locate } from "@/components/ride/places";
import { announce, metresBetween, type LatLng, type Route } from "@/components/ride/route";
import { whatsappLink } from "@/components/ride/support";
import { riderApi, type RiderJob, type RiderMe, type RiderOffer, type RiderWallet } from "@/lib/rider-api";
import { bikePhotosDay, missingBikePhotos } from "@/lib/bike-photos";
import { cn } from "@/lib/utils";
import { agreementSeen } from "./AgreementPanel";
import { LiveNavigate } from "./LiveNavigate";
import { LiveProfile, type ProfilePage } from "./LiveProfile";
import { LiveWallet } from "./LiveWallet";
import { enableRiderPush, riderPushState, type RiderPushState } from "./rider-push";

const LiveMap = dynamic(() => import("@/components/ride/live/LiveMapInner").then((m) => m.LiveMapInner), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-r-card2" />,
});

/** The rider's position from their phone's GPS while they have an order. */
function useRiderPosition(on: boolean) {
  const [at, setAt] = useState<LatLng | null>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!on || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setAt([p.coords.latitude, p.coords.longitude]);
        setBlocked(false);
      },
      (e) => setBlocked(e.code === e.PERMISSION_DENIED),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on]);
  return { at, blocked };
}

/** Pickup and drop-off on the map, from the order's addresses. */
function usePlaces(job: Pick<RiderJob, "pickupAddress" | "pickupArea" | "dropoffAddress" | "dropoffArea">) {
  const [pickup, setPickup] = useState<{ at: LatLng; exact: boolean } | null>(null);
  const [drop, setDrop] = useState<{ at: LatLng; exact: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const p = await locate(job.pickupAddress, job.pickupArea);
      if (live) setPickup(p);
      const d = await locate(job.dropoffAddress, job.dropoffArea);
      if (live) setDrop(d);
    })();
    return () => {
      live = false;
    };
  }, [job.pickupAddress, job.pickupArea, job.dropoffAddress, job.dropoffArea]);
  return { pickup, drop };
}

const eta = (r: Route | null) =>
  r && r.metres ? `${Math.max(1, Math.round(r.seconds / 60))} min · ${(r.metres / 1000).toFixed(1)} km` : null;

/** Pickup and drop-off places, for any order or request. */
type Places = Pick<RiderJob, "pickupAddress" | "pickupArea" | "dropoffAddress" | "dropoffArea">;

const tel = (p: string) => `tel:${p.replace(/\s/g, "")}`;
const money = (n: number | null) => (n == null ? "—" : `GHS ${n.toFixed(2)}`);
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const directionsTo = (at: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${at[0]},${at[1]}&travelmode=two-wheeler`;
const directions = (address: string, area: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address}, ${area}, Ghana`)}`;

/**
 * The order the rider is doing, full screen like the design: map on top,
 * then who and where, Call and Directions, the pickup code or the payment,
 * and one big button for the next step. No scrolling for the main things.
 */
function ActiveDelivery({
  job,
  others,
  rider,
  blocked,
  help,
  onMove,
  onRefresh,
  onHome,
  onPick,
}: {
  job: RiderJob;
  others: RiderJob[];
  rider: LatLng | null;
  blocked: boolean;
  help: string;
  onMove: (status: "picked_up" | "delivered") => Promise<void>;
  onRefresh: () => Promise<void>;
  onHome: () => void;
  onPick: (id: string) => void;
}) {
  const toShop = job.status === "new" || job.status === "confirmed";
  const { pickup, drop } = usePlaces(job);
  const [route, setRoute] = useState<Route | null>(null);
  const [recenter, setRecenter] = useState(0);
  const [nav, setNav] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payNote, setPayNote] = useState("");
  const onRoute = useCallback((r: Route) => setRoute(r), []);
  // The customer paid the business for everything: nothing for the rider to collect.
  const paid = job.paymentStatus === "paid" || Boolean(job.businessCollects);
  /** Riders take money only when Parcela agreed it for this order. */
  const takesCash = job.payChoice === "on-delivery";
  const target = toShop ? pickup : drop;
  const place = toShop ? job.businessName : job.customerName;
  const address = toShop ? `${job.pickupAddress}, ${job.pickupArea}` : `${job.dropoffAddress}, ${job.dropoffArea}`;
  const phone = toShop ? job.businessPhone : job.customerPhone;
  const outside = target?.exact
    ? directionsTo(target.at)
    : directions(toShop ? job.pickupAddress : job.dropoffAddress, toShop ? job.pickupArea : job.dropoffArea);

  async function cash() {
    if (!job.price) return;
    const due = job.amountDue ?? job.price;
    if (!window.confirm(`Did ${job.customerName} give you GHS ${due} in cash?`)) return;
    setBusy(true);
    try {
      await riderApi.collectCash(job.id);
      announce(`Cash recorded. ${due} cedis.`);
      await onRefresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't record the cash.");
    } finally {
      setBusy(false);
    }
  }
  async function payLink() {
    setBusy(true);
    try {
      const r = await riderApi.sendPayLink(job.id);
      setPayNote(r.sent ? "Payment link sent by SMS. Wait for Paid to show, then hand over." : "SMS is off. Ask Parcela to send the link.");
    } catch (e) {
      setPayNote(e instanceof Error ? e.message : "Couldn't send the link.");
    } finally {
      setBusy(false);
    }
  }
  async function next() {
    if (!toShop && !window.confirm(`Mark ${job.reference} as delivered to ${job.customerName}?`)) return;
    setBusy(true);
    await onMove(toShop ? "picked_up" : "delivered");
    setBusy(false);
  }

  if (nav)
    return (
      <LiveNavigate
        rider={rider}
        blocked={blocked}
        pickup={pickup?.at ?? null}
        drop={drop?.at ?? null}
        leg={toShop ? "pickup" : "drop"}
        place={place}
        address={address}
        phone={phone}
        outsideHref={outside}
        onExit={() => setNav(false)}
      />
    );

  return (
    <div className="relative isolate flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="ride-keep-dark relative h-[40%] shrink-0">
        <LiveMap rider={rider} pickup={pickup?.at ?? null} drop={drop?.at ?? null} leg={toShop ? "pickup" : "drop"} recenter={recenter} onRoute={onRoute} />
        <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[600] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onHome}
            aria-label="Back to home"
            className="flex h-11 items-center gap-1.5 rounded-full bg-[#0e100f]/90 px-3.5 text-[14px] font-semibold text-white ring-1 ring-white/10"
          >
            <House className="size-4" /> Home
          </button>
          <span className="flex h-11 items-center gap-1.5 rounded-full bg-[#0e100f]/90 px-3.5 text-[14px] font-semibold text-white ring-1 ring-white/10">
            <Package className="size-4" /> {job.reference}
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-9 left-3 z-[600] flex flex-col items-start gap-1.5">
          {eta(route) && (
            <span className="rounded-full bg-[#0e100f]/85 px-3 py-1 text-[13px] font-semibold text-leaf ring-1 ring-white/10">
              {eta(route)} {toShop ? "to pickup" : "to customer"}
            </span>
          )}
          {target && !target.exact && (
            <span className="rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#1a1300]">Pin shows the area. Call for the exact spot.</span>
          )}
          {blocked && (
            <span className="flex items-center gap-1 rounded-full bg-rose-500/90 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <LocateOff className="size-3" /> Turn on location to see yourself
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setRecenter((n) => n + 1)}
          aria-label="Re-centre map"
          className="absolute bottom-9 right-3 z-[600] flex size-10 items-center justify-center rounded-full bg-[#0e100f]/90 text-white ring-1 ring-white/10"
        >
          <Crosshair className="size-[18px]" />
        </button>
      </div>

      <div className="relative z-10 -mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-t-[28px] bg-r-card px-4 pb-4 pt-4 shadow-[0_-10px_30px_rgb(0_0_0/0.35)]">
        {others.length > 0 && (
          <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {[job, ...others].map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onPick(j.id)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold",
                  j.id === job.id ? "bg-leaf text-r-onleaf" : "bg-white/[0.07] text-r-fg/70",
                )}
              >
                {j.reference} · {j.status === "picked_up" ? "deliver" : "pick up"}
              </button>
            ))}
          </div>
        )}

        <ol className="flex gap-1.5">
          {["Pick up", "Deliver"].map((s, i) => (
            <li key={s} className="flex-1">
              <span className={cn("block h-1.5 rounded-full", i === 0 || !toShop ? "bg-leaf" : "bg-white/10")} />
              <span className={cn("mt-1.5 block text-xs font-semibold", (i === 0) === toShop ? "text-r-fg" : "text-r-fg/40")}>{s}</span>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06]">
            {toShop ? <Store className="size-6" /> : <MapPin className="size-6 text-leaf" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-medium uppercase tracking-[0.08em] text-r-fg/45">{toShop ? "Pick up from" : "Deliver to"}</span>
            <span className="font-display block truncate text-xl font-semibold leading-tight">{place}</span>
            <span className="block text-[14px] leading-snug text-r-fg/60">{address}</span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_1.6fr] gap-2">
          <a href={tel(phone)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/[0.08] text-[15px] font-semibold">
            <Phone className="size-[18px]" /> Call
          </a>
          <button type="button" onClick={() => setNav(true)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf">
            <Navigation className="size-[18px]" /> Directions
          </button>
        </div>

        {toShop ? (
          <div className="mt-4 rounded-[22px] bg-leaf p-4 text-r-onleaf">
            <p className="text-[14px] font-medium text-r-onleaf/70">Pickup code · say it to the shop</p>
            {job.pickupCode && (
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {job.pickupCode.split("").map((n, i) => (
                  <span key={i} className="font-display flex h-14 items-center justify-center rounded-2xl bg-white/45 text-[1.9rem] font-semibold">
                    {n}
                  </span>
                ))}
              </div>
            )}
            <p className="mt-3 flex items-center gap-2 text-[14px] text-r-onleaf/75">
              <Package className="size-4 shrink-0" /> {job.item} · {job.size}
            </p>
          </div>
        ) : (
          <div className={cn("mt-4 rounded-[22px] p-4 ring-1", paid ? "bg-leaf/10 ring-leaf/30" : "bg-amber-400/10 ring-amber-400/25")}>
            {paid ? (
              <>
                <p className="flex items-center gap-2 text-[16px] font-semibold text-leaf">
                  <CheckCircle2 className="size-5" /> Paid already. Nothing to collect.
                </p>
                {job.businessCollects && (
                  <p className="mt-1 text-[14px] text-r-fg/70">
                    The customer paid {job.businessName}. Don&apos;t take any money from the customer.
                  </p>
                )}
              </>
            ) : job.price ? (
              <>
                <p className="text-[13px] text-r-fg/60">{job.goodsAmount ? "Customer pays goods + delivery" : "Customer pays the delivery fee"}</p>
                <p className="font-display text-[1.6rem] font-semibold">GHS {job.amountDue ?? job.price}</p>
                {job.goodsAmount ? (
                  <p className="text-[13px] text-r-fg/60">
                    Goods GHS {job.goodsAmount} + delivery GHS {job.price}
                  </p>
                ) : null}
                {!takesCash && (
                  <p className="mt-1 text-[14px] text-r-fg/75">
                    Not paid yet. Don&apos;t take cash: send the payment link, or call Parcela.
                  </p>
                )}
                <div className={cn("mt-2.5 grid gap-2", takesCash && "grid-cols-2")}>
                  {takesCash && <button type="button" disabled={busy} onClick={cash} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-r-card text-[14px] font-semibold ring-1 ring-white/10 disabled:opacity-50">
                    <Banknote className="size-4" /> Got cash
                  </button>}
                  <button type="button" disabled={busy} onClick={payLink} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-r-card text-[14px] font-semibold ring-1 ring-white/10 disabled:opacity-50">
                    <Smartphone className="size-4" /> Payment link
                  </button>
                </div>
                {payNote && <p className="mt-2 text-[13px] text-r-fg/70">{payNote}</p>}
              </>
            ) : (
              <p className="text-[14px] text-r-fg/70">No price on this order yet. Call Parcela before you collect any money.</p>
            )}
            <p className="mt-3 flex items-center gap-2 text-[14px] text-r-fg/65">
              <Package className="size-4 shrink-0" /> {job.item} · {job.size}
            </p>
          </div>
        )}

        {job.notes && <p className="mt-3 rounded-2xl bg-white/[0.04] px-3.5 py-2.5 text-[14px] text-r-fg/75">Note: {job.notes}</p>}

        <a href={help} target="_blank" rel="noopener noreferrer" className="mx-auto mt-4 block py-2 text-center text-[15px] font-semibold text-rose-300">
          Can&apos;t complete this delivery?
        </a>
      </div>

      <div className="shrink-0 border-t border-white/[0.07] bg-r-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void next()}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-leaf text-[17px] font-semibold text-r-onleaf disabled:opacity-50"
        >
          {busy && <Loader2 className="size-5 animate-spin" />}
          {toShop ? "I've picked it up" : "Delivered"}
        </button>
      </div>
    </div>
  );
}

/** A new delivery request that pops up over the app: 30 seconds to accept or decline. */
function IncomingRequest({
  offer,
  rider,
  onAccept,
  onDecline,
  onTimeout,
}: {
  offer: RiderOffer | null;
  rider: LatLng | null;
  onAccept: (o: RiderOffer) => Promise<void>;
  onDecline: (o: RiderOffer) => Promise<void>;
  onTimeout: (o: RiderOffer) => void;
}) {
  const [left, setLeft] = useState(30);
  const [busy, setBusy] = useState<"" | "accept" | "decline">("");
  const shown = useRef<RiderOffer | null>(null);
  if (offer) shown.current = offer;
  const o = offer ?? shown.current;
  const id = offer?.id;

  useEffect(() => {
    if (!id) return;
    setLeft(30);
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [id]);
  useEffect(() => {
    if (offer && left === 0 && !busy) onTimeout(offer);
  }, [left, offer, busy, onTimeout]);

  const run = async (what: "accept" | "decline") => {
    if (!offer) return;
    setBusy(what);
    try {
      await (what === "accept" ? onAccept(offer) : onDecline(offer));
    } finally {
      setBusy("");
    }
  };

  return (
    <Sheet open={Boolean(offer)}>
      {o && (
        <>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf/15 px-3 py-1.5 text-[13px] font-semibold text-leaf">
              <BellRing className="size-4" /> New delivery request
            </span>
            <span className="relative flex size-12 items-center justify-center">
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#88e07b" strokeWidth="3" pathLength={30} strokeDasharray={`${left} 30`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />
              </svg>
              <span className="font-display text-sm font-bold">{left}s</span>
            </span>
          </div>
          {o.earning != null && (
            <>
              <p className="mt-2 text-[15px] text-r-fg/60">{o.priceConfirmed ? "You earn" : "You earn about"}</p>
              <p className="font-display text-5xl font-semibold tracking-tight">{money(o.earning)}</p>
            </>
          )}
          <OfferMap offer={o} rider={rider} />
          <ol className="relative mt-4 space-y-4">
            <span className="absolute left-[19px] top-10 h-[calc(100%-4.5rem)] w-0.5 bg-white/10" aria-hidden />
            <li className="flex gap-3">
              <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-r-card2 text-leaf">
                <Store className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-r-fg/45">Pick up</span>
                <span className="font-display block font-bold">
                  {o.businessName} · {o.pickupArea}
                </span>
                <span className="block text-sm text-r-fg/55">{o.pickupAddress}</span>
              </span>
            </li>
            <li className="flex gap-3">
              <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf text-r-onleaf">
                <MapPin className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-r-fg/45">Deliver to</span>
                <span className="font-display block font-bold">{o.dropoffArea}</span>
                <span className="block text-sm text-r-fg/55">{o.dropoffAddress}</span>
              </span>
            </li>
          </ol>
          <p className="mt-3 flex flex-wrap gap-1.5 text-[13px]">
            <span className="rounded-full bg-white/[0.07] px-2.5 py-1">
              {o.item} · {o.size}
            </span>
            {o.businessCollects ? (
              <span className="rounded-full bg-leaf/15 px-2.5 py-1 font-semibold text-leaf">Paid already · collect nothing</span>
            ) : (
              o.payChoice && (
                <span className="rounded-full bg-white/[0.07] px-2.5 py-1">{o.payChoice === "online" ? "Customer pays online" : "Customer pays on delivery"}</span>
              )
            )}
          </p>
          {o.notes && <p className="mt-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[13px] text-r-fg/70">Note: {o.notes}</p>}
          <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void run("decline")}
              className="flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-white/[0.08] text-[16px] font-semibold disabled:opacity-60"
            >
              {busy === "decline" && <Loader2 className="size-4 animate-spin" />} Decline
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void run("accept")}
              className="flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-leaf text-[17px] font-semibold text-r-onleaf disabled:opacity-60"
            >
              {busy === "accept" && <Loader2 className="size-4 animate-spin" />} Accept
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function OfferMap({ offer, rider }: { offer: Places; rider: LatLng | null }) {
  const { pickup, drop } = usePlaces(offer);
  return (
    <div className="mt-4 h-40 overflow-hidden rounded-3xl ring-1 ring-white/[0.06]">
      <LiveMap rider={rider} pickup={pickup?.at ?? null} drop={drop?.at ?? null} leg="pickup" recenter={0} />
    </div>
  );
}

/** Where each request's pickup is, looked up one at a time (the lookups are cached). */
function usePickupSpots(offers: RiderOffer[]) {
  const [spots, setSpots] = useState<Record<string, LatLng | null>>({});
  const key = offers.map((o) => o.id).join();
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const o of offers) {
        if (!live) return;
        const f = await locate(o.pickupAddress, o.pickupArea);
        if (live) setSpots((s) => (o.id in s ? s : { ...s, [o.id]: f?.at ?? null }));
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return spots;
}

const SORTS = [
  { id: "near", label: "Nearest" },
  { id: "pay", label: "Best pay" },
  { id: "new", label: "Newest" },
] as const;

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
};
const kmText = (m: number) => (m < 1000 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toFixed(1)} km`);

/** Open delivery requests in the rider's city: search by place, nearest first. */
function FindDeliveries({
  offers,
  rider,
  online,
  canGoOnline,
  switching,
  onGoOnline,
  onOpen,
  onBack,
}: {
  offers: RiderOffer[];
  rider: LatLng | null;
  online: boolean;
  canGoOnline: boolean;
  switching: boolean;
  onGoOnline: () => void;
  onOpen: (o: RiderOffer) => void;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number]["id"]>("near");
  const spots = usePickupSpots(offers);
  const q = text.trim().toLowerCase();
  const away = (o: RiderOffer) => (rider && spots[o.id] ? metresBetween(rider, spots[o.id]!) : null);
  const list = offers
    .filter(
      (o) =>
        !q ||
        `${o.pickupArea} ${o.pickupAddress} ${o.dropoffArea} ${o.dropoffAddress} ${o.businessName} ${o.reference}`.toLowerCase().includes(q),
    )
    .map((o) => ({ o, m: away(o) }))
    .sort((a, b) =>
      sort === "pay"
        ? (b.o.earning ?? 0) - (a.o.earning ?? 0)
        : sort === "new"
          ? b.o.createdAt.localeCompare(a.o.createdAt)
          : (a.m ?? Infinity) - (b.m ?? Infinity),
    );

  return (
    <div className="px-4 pb-8 pt-[max(0.9rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="font-display text-[1.5rem] font-semibold">Find deliveries</h1>
      </header>

      {!online ? (
        <div className="mt-5 rounded-3xl bg-r-card p-5 text-center ring-1 ring-white/[0.07]">
          <p className="font-display text-lg font-semibold">Go online to see deliveries</p>
          <p className="mt-1 text-sm text-r-fg/55">Open requests in your city show here once you&apos;re online.</p>
          <button
            type="button"
            onClick={onGoOnline}
            disabled={switching || !canGoOnline}
            className="mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-leaf px-6 font-semibold text-r-onleaf disabled:opacity-50"
          >
            {switching ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4" />} Go online
          </button>
        </div>
      ) : (
        <>
          <label className="mt-4 flex h-12 items-center gap-3 rounded-full bg-r-card px-4 ring-1 ring-white/[0.07] focus-within:ring-leaf/50">
            <Search className="size-5 shrink-0 text-r-fg/60" />
            <span className="sr-only">Search by place</span>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search area, street or shop"
              className="ride-input min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/45"
            />
            {text && (
              <button type="button" onClick={() => setText("")} aria-label="Clear">
                <X className="size-4 text-r-fg/50" />
              </button>
            )}
          </label>
          <div className="mt-3 flex gap-2">
            {SORTS.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setSort(x.id)}
                className={cn(
                  "h-9 rounded-full px-4 text-sm font-medium ring-1",
                  sort === x.id ? "bg-leaf text-r-onleaf ring-leaf" : "bg-r-card text-r-fg/70 ring-white/[0.07]",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
          {!rider && sort === "near" && <p className="mt-2 px-1 text-[13px] text-r-fg/50">Turn on location to sort by distance.</p>}

          {list.length === 0 ? (
            <p className="mt-4 rounded-3xl bg-r-card p-4 text-sm text-r-fg/55">
              {q ? `No open delivery matches “${text}”.` : "No open deliveries right now. New ones pop up as soon as they're booked."}
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {list.map(({ o, m }) => (
                <li key={o.id}>
                  <button type="button" onClick={() => onOpen(o)} className="w-full rounded-3xl bg-r-card p-4 text-left ring-1 ring-white/[0.07] active:scale-[0.99]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-2xl font-semibold text-leaf">{money(o.earning)}</p>
                        <p className="text-[13px] text-r-fg/50">
                          {m != null ? `${kmText(m)} to pickup · ` : ""}
                          {ago(o.createdAt)}
                        </p>
                      </div>
                      <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[12px]">{o.size}</span>
                    </div>
                    <div className="mt-3 space-y-1.5 text-[14px]">
                      <p className="flex items-center gap-2">
                        <Store className="size-4 shrink-0 text-r-fg/50" />
                        <span className="min-w-0 truncate">
                          <b className="font-semibold">{o.pickupArea}</b> · {o.businessName}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin className="size-4 shrink-0 text-leaf" />
                        <span className="min-w-0 truncate">
                          <b className="font-semibold">{o.dropoffArea}</b> · {o.dropoffAddress}
                        </span>
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Home for approved riders: the orders the team assigned to them. */
type Tab = "home" | "orders" | "wallet" | "me" | "find";

const TODAY_LABEL = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const sameDay = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const DAY = 86_400_000;

/** Papers that run out within 30 days (or already have), and police clearance due. */
function papersDue(me: RiderMe) {
  const list: { label: string; note: string }[] = [];
  const check = (label: string, iso: string | null, verb = "Expires") => {
    if (!iso) return;
    const days = Math.ceil((new Date(iso).getTime() - Date.now()) / DAY);
    if (Number.isNaN(days) || days > 30) return;
    list.push({ label, note: days < 0 ? "Expired. Upload a new one." : days === 0 ? `${verb} today` : `${verb} in ${days} day${days === 1 ? "" : "s"}` });
  };
  check("Riding licence", me.licenceExpiry);
  check("Bike insurance", me.insuranceExpiry);
  check("Roadworthy certificate", me.roadworthyExpiry);
  check("Police clearance", me.policeDueAt, "Due");
  return list;
}

function Avatar({ me, size = "md" }: { me: RiderMe; size?: "md" | "lg" }) {
  const initials = me.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  const box = size === "md" ? "size-11 text-base" : "size-20 text-2xl";
  return me.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={me.photo} alt="" className={cn("shrink-0 rounded-full object-cover", box)} />
  ) : (
    <span className={cn("font-display flex shrink-0 items-center justify-center rounded-full bg-leaf/15 font-bold text-leaf", box)}>{initials}</span>
  );
}

/** Slide-in menu from the left, opened from the name at the top of Home. */
function SideMenu({
  me,
  open,
  tab,
  help,
  onClose,
  onGo,
  onLogOut,
}: {
  me: RiderMe;
  open: boolean;
  tab: Tab;
  help: string;
  onClose: () => void;
  onGo: (t: Tab) => void;
  onLogOut: () => void;
}) {
  const main = [
    { id: "home", label: "Home", icon: House },
    { id: "orders", label: "My deliveries", icon: ListChecks },
    { id: "wallet", label: "Wallet", icon: Wallet },
    { id: "me", label: "Profile and ID card", icon: UserRound },
  ] as const;
  return (
    <div className={cn("absolute inset-0 z-40", !open && "pointer-events-none")} aria-hidden={!open}>
      <div className={cn("absolute inset-0 bg-black/60 transition-opacity duration-300", open ? "opacity-100" : "opacity-0")} onClick={onClose} />
      <nav
        aria-label="Menu"
        className={cn(
          "absolute inset-y-0 left-0 flex w-[82%] max-w-[320px] flex-col bg-r-card text-r-fg shadow-2xl transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-start justify-between px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div>
            <Avatar me={me} size="lg" />
            <p className="font-display mt-3 text-lg font-semibold leading-tight">{me.name}</p>
            <p className="mt-0.5 text-sm text-r-fg/50">{me.code}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs">
              <span className={cn("size-2 rounded-full", me.online ? "bg-leaf" : "bg-white/35")} />
              {me.online ? "Online" : "Offline"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex size-10 items-center justify-center rounded-full hover:bg-white/5">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto border-t border-white/[0.06] px-3 py-3">
          {main.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onGo(id)}
              className={cn(
                "flex min-h-12 w-full items-center gap-3.5 rounded-2xl px-3 text-left text-[15px]",
                tab === id ? "bg-leaf/15 font-semibold text-leaf" : "text-r-fg/85 hover:bg-white/[0.04]",
              )}
            >
              <Icon className="size-5" strokeWidth={2} />
              {label}
            </button>
          ))}
          <div className="my-3 border-t border-white/[0.06]" />
          <a href={help} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3.5 rounded-2xl px-3 text-[15px] text-r-fg/85 hover:bg-white/[0.04]">
            <MessageCircle className="size-5" /> Help and support
          </a>
        </div>
        <button
          type="button"
          onClick={onLogOut}
          className="mx-3 mb-[max(1rem,env(safe-area-inset-bottom))] flex min-h-12 items-center gap-3.5 rounded-2xl px-3 text-[15px] text-rose-300 hover:bg-rose-500/10"
        >
          <LogOut className="size-5" /> Log out
        </button>
      </nav>
    </div>
  );
}

function TabBar({ tab, setTab, owed, active }: { tab: Tab; setTab: (t: Tab) => void; owed: boolean; active: number }) {
  const items = [
    { id: "home", label: "Home", icon: House },
    { id: "orders", label: "Orders", icon: ListChecks },
    { id: "wallet", label: "Wallet", icon: Wallet },
    { id: "me", label: "Me", icon: UserRound },
  ] as const;
  return (
    <nav className="grid shrink-0 grid-cols-4 border-t border-white/[0.07] bg-r-card pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => setTab(id)}
          aria-current={tab === id ? "page" : undefined}
          className={cn("relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", tab === id ? "text-r-fg" : "text-r-fg/45")}
        >
          <span className={cn("flex size-10 items-center justify-center rounded-full transition-colors", tab === id && "bg-leaf text-r-onleaf")}>
            <Icon className="size-[22px]" strokeWidth={tab === id ? 2.4 : 2} />
          </span>
          {label}
          {id === "wallet" && owed && <span className="absolute right-[calc(50%-20px)] top-2 size-2.5 rounded-full bg-rose-500 ring-2 ring-r-card" />}
          {id === "orders" && active > 0 && (
            <span className="absolute right-[calc(50%-24px)] top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-r-card">
              {active}
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}

const STATUS_LABEL: Record<RiderJob["status"], string> = {
  new: "Go to pickup",
  confirmed: "Go to pickup",
  picked_up: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** One past or current delivery in a list. */
function OrderRow({ job, onOpen }: { job: RiderJob; onOpen?: () => void }) {
  const live = job.status !== "delivered" && job.status !== "cancelled";
  return (
    <li>
      <button type="button" onClick={onOpen} disabled={!onOpen} className="flex w-full items-center gap-3 py-3.5 text-left">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-r-fg/80">
          <Package className="size-5" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] text-r-fg/45">
            #{job.reference} · {when(job.updatedAt)}
          </span>
          <span className="block truncate font-medium">
            {job.pickupArea} → {job.dropoffArea}
          </span>
        </span>
        <span className="shrink-0 text-right">
          {job.status === "delivered" && job.riderShare != null && <span className="block text-sm font-semibold text-leaf">{money(job.riderShare)}</span>}
          <span className={cn("block text-[12px] font-medium", live ? "text-amber-300" : job.status === "delivered" ? "text-r-fg/45" : "text-rose-300")}>
            {job.status === "delivered" && job.confirmed === false ? "Parcela is checking" : STATUS_LABEL[job.status]}
          </span>
        </span>
      </button>
    </li>
  );
}

/** The rider's app once approved: Home, Orders, Wallet and Me, like the design. */
export function LiveJobs({ me, onLogOut, onMe }: { me: RiderMe; onLogOut: () => void; onMe?: (m: RiderMe) => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [alerts, setAlerts] = useState<RiderPushState | "busy">("on");
  const [wallet, setWallet] = useState<RiderWallet | null>(null);
  const [switching, setSwitching] = useState(false);
  const [offers, setOffers] = useState<RiderOffer[]>([]);
  /** Requests whose 30 seconds ran out: they wait on Home instead of popping up again. */
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  /** Which open order the delivery screen shows, and whether the rider went back to Home. */
  const [focus, setFocus] = useState<string | null>(null);
  const [dash, setDash] = useState(false);
  const knownOffers = useRef<Set<string> | null>(null);
  const online = Boolean(me.online);

  /** New delivery requests while online; read out the newest one when it arrives. */
  const loadOffers = useCallback(async () => {
    if (!online) {
      setOffers([]);
      knownOffers.current = null;
      return;
    }
    try {
      const list = await riderApi.offers();
      if (knownOffers.current) {
        const fresh = list.find((o) => !knownOffers.current!.has(o.id));
        if (fresh) announce(`New delivery request. ${fresh.pickupArea} to ${fresh.dropoffArea}. Tap accept to take it.`);
      } else if (list[0]) {
        announce(`${list.length} delivery request${list.length > 1 ? "s" : ""} waiting.`);
      }
      knownOffers.current = new Set(list.map((o) => o.id));
      setOffers(list);
    } catch {
      // Try again on the next round.
    }
  }, [online]);

  useEffect(() => {
    void loadOffers();
    if (!online) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void loadOffers();
    }, 15_000);
    return () => clearInterval(id);
  }, [online, loadOffers]);
  useEffect(() => {
    // Keep this phone signed up for alerts if the rider already allowed them.
    void riderPushState().then((st) => {
      setAlerts(st);
      if (st === "off" && typeof Notification !== "undefined" && Notification.permission === "granted") {
        void enableRiderPush(false).then(setAlerts).catch(() => undefined);
      }
    });
  }, []);
  async function turnOnAlerts() {
    setAlerts("busy");
    try {
      setAlerts(await enableRiderPush(true));
    } catch (e) {
      setAlerts("off");
      window.alert(e instanceof Error ? e.message : "Couldn't turn on alerts.");
    }
  }
  const [jobs, setJobs] = useState<RiderJob[] | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);
  const known = useRef<Set<string> | null>(null);

  /** The number on the app icon on the home screen: orders still to finish. */
  function showIconCount(count: number) {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (count > 0) void nav.setAppBadge?.(count)?.catch(() => {});
      else void nav.clearAppBadge?.()?.catch(() => {});
    } catch {
      // Phones without icon numbers just skip this.
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    void riderApi.wallet().then(setWallet, () => undefined);
    try {
      const list = await riderApi.jobs();
      // Read out orders that arrived since the last check.
      const ids = new Set(list.map((j) => j.id));
      if (known.current) {
        const fresh = list.filter((j) => !known.current!.has(j.id) && j.status !== "delivered" && j.status !== "cancelled");
        if (fresh[0]) {
          announce(`New order from ${fresh[0].businessName} in ${fresh[0].pickupArea}, to ${fresh[0].dropoffArea}.`);
          // Open the new order straight away.
          setFocus(fresh[0].id);
          setDash(false);
          setTab("home");
        }
      }
      known.current = ids;
      setJobs(list);
      showIconCount(list.filter((j) => j.status !== "delivered" && j.status !== "cancelled").length);
      setProblem("");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't load your orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  async function move(job: RiderJob, status: "picked_up" | "delivered") {
    try {
      await riderApi.moveJob(job.id, status);
      announce(status === "picked_up" ? `Picked up. Now deliver to ${job.customerName} in ${job.dropoffArea}.` : "Delivered. Well done. Parcela will check with the customer, then send your money.");
      await load();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't update the order.");
    }
  }

  async function acceptOffer(offer: RiderOffer) {
    try {
      await riderApi.acceptOffer(offer.id);
      announce(`Accepted. Go to ${offer.businessName} in ${offer.pickupArea}.`);
      setOffers((l) => l.filter((o) => o.id !== offer.id));
      setFocus(offer.id);
      setDash(false);
      setTab("home");
      await load();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't accept this delivery.");
      await loadOffers();
    }
  }

  async function declineOffer(offer: RiderOffer) {
    setOffers((l) => l.filter((o) => o.id !== offer.id));
    await riderApi.declineOffer(offer.id).catch(() => undefined);
  }

  async function switchOnline() {
    const next = !me.online;
    if (next) navigator.geolocation?.getCurrentPosition(() => {}, () => {}, { enableHighAccuracy: true });
    setSwitching(true);
    try {
      const updated = await riderApi.setOnline(next);
      onMe?.(updated);
      announce(next ? "You're online. New orders will show here and on your lock screen." : "You're offline.");
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Couldn't change that. Try again.");
    } finally {
      setSwitching(false);
    }
  }

  const all = jobs ?? [];
  const active = all.filter((j) => j.status !== "delivered" && j.status !== "cancelled");
  const finished = all.filter((j) => j.status === "delivered" || j.status === "cancelled");
  // Ask for location as soon as the rider is in the app, so the map works when an order comes.
  const { at: riderAt, blocked } = useRiderPosition(true);
  const help = whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I need help.`);
  const q = query.trim().toLowerCase();
  const matches = (j: RiderJob) =>
    !q || `${j.reference} ${j.pickupArea} ${j.dropoffArea} ${j.businessName} ${j.customerName}`.toLowerCase().includes(q);
  const todayEarnings = (wallet?.entries ?? []).filter((e) => e.type === "earning" && e.status === "done" && sameDay(e.at));
  const earnedToday = todayEarnings.reduce((n, e) => n + e.amount, 0);
  const cashHeld = wallet?.cashOwed ?? 0;
  const cashLimit = wallet?.cashLimit ?? 500;
  const over = Boolean(wallet?.overCashLimit);
  const due = papersDue(me);
  const bikeLeft = missingBikePhotos(me.documents).length;
  const canGoOnline = me.status === "active";
  const goHome = () => setTab("home");
  // Newly approved riders (and everyone after the terms change) are pointed to their agreement once.
  const [profilePage, setProfilePage] = useState<ProfilePage>("main");
  const [newAgreement, setNewAgreement] = useState(false);
  useEffect(() => {
    if (tab !== "me") setProfilePage("main");
    setNewAgreement(!agreementSeen(me));
  }, [tab, me]);
  const waiting = offers.filter((o) => dismissed.has(o.id));
  const popup = offers.find((o) => o.id === chosen) ?? offers.find((o) => !dismissed.has(o.id)) ?? null;
  const dismiss = useCallback((o: RiderOffer) => {
    setDismissed((d) => new Set(d).add(o.id));
    setChosen(null);
  }, []);
  const current = tab === "home" && !dash && active.length ? (active.find((j) => j.id === focus) ?? active[0]) : null;

  let page: ReactNode;
  if (current)
    page = (
      <ActiveDelivery
        key={current.id}
        job={current}
        others={active.filter((j) => j.id !== current.id)}
        rider={riderAt}
        blocked={blocked}
        help={whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I can't complete delivery ${current.reference}.`)}
        onMove={(st) => move(current, st)}
        onRefresh={load}
        onHome={() => setDash(true)}
        onPick={setFocus}
      />
    );
  else if (tab === "wallet") page = <LiveWallet me={me} onBack={goHome} />;
  else if (tab === "find")
    page = (
      <FindDeliveries
        offers={offers}
        rider={riderAt}
        online={online}
        canGoOnline={canGoOnline}
        switching={switching}
        onGoOnline={switchOnline}
        onOpen={(o) => setChosen(o.id)}
        onBack={goHome}
      />
    );
  else if (tab === "me") page = <LiveProfile me={me} start={profilePage} onBack={goHome} onMe={(m) => onMe?.(m)} onLogOut={onLogOut} />;
  else if (tab === "orders")
    page = (
      <div className="px-4 pb-8 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <h1 className="font-display text-[1.5rem] font-semibold">My deliveries</h1>
        <label className="mt-3 flex h-12 items-center gap-3 rounded-full bg-r-card px-4 ring-1 ring-white/[0.07] focus-within:ring-leaf/50">
          <Search className="size-5 shrink-0 text-r-fg/60" />
          <span className="sr-only">Search your deliveries</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code, area or name"
            className="ride-input min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/45"
          />
        </label>
        {jobs === null ? (
          <div className="mt-10 flex justify-center">
            <Loader2 className="size-7 animate-spin text-leaf" />
          </div>
        ) : all.filter(matches).length === 0 ? (
          <p className="mt-4 rounded-3xl bg-r-card p-4 text-sm text-r-fg/55">{q ? `No delivery matches “${query}”.` : "No deliveries yet. Your first one will show here."}</p>
        ) : (
          <>
            {active.filter(matches).length > 0 && (
              <>
                <h2 className="mt-5 px-1 text-[13px] font-medium text-r-fg/45">Now</h2>
                <ul className="mt-2 divide-y divide-white/[0.06] rounded-3xl bg-r-card px-4 ring-1 ring-white/[0.07]">
                  {active.filter(matches).map((j) => (
                    <OrderRow
                      key={j.id}
                      job={j}
                      onOpen={() => {
                        setFocus(j.id);
                        setDash(false);
                        setTab("home");
                      }}
                    />
                  ))}
                </ul>
              </>
            )}
            {finished.filter(matches).length > 0 && (
              <>
                <h2 className="mt-5 px-1 text-[13px] font-medium text-r-fg/45">Earlier</h2>
                <ul className="mt-2 divide-y divide-white/[0.06] rounded-3xl bg-r-card px-4 ring-1 ring-white/[0.07]">
                  {finished.filter(matches).map((j) => (
                    <OrderRow key={j.id} job={j} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    );
  else
    page = (
      <div className="px-4 pb-6 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full bg-r-card py-1.5 pl-1.5 pr-3.5 text-left ring-1 ring-white/[0.07]"
          >
            <Avatar me={me} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold leading-tight">{me.name}</span>
              <span className="block text-[12px] text-r-fg/50">
                {me.rating?.average != null ? <span className="font-semibold text-amber-500">★ {me.rating.average.toFixed(1)} · </span> : null}
                {me.code} · {TODAY_LABEL()}
              </span>
            </span>
            <span className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06]">
              <Menu className="size-[18px]" />
            </span>
          </button>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh"
            className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]"
          >
            <RefreshCw className={cn("size-5", loading && "animate-spin")} />
          </button>
        </header>

        <label className="mt-3 flex h-14 items-center gap-3 rounded-full bg-r-card px-5 ring-1 ring-white/[0.07] focus-within:ring-leaf/50">
          <Search className="size-5 shrink-0 text-r-fg/60" />
          <span className="sr-only">Search your deliveries</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your deliveries"
            className="ride-input min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/45"
          />
        </label>

        {bikeLeft > 0 && (
          <button
            type="button"
            onClick={() => {
              setProfilePage("bike");
              setTab("me");
            }}
            className="mt-3 flex w-full items-center gap-3 rounded-[22px] bg-amber-400/10 p-4 text-left ring-1 ring-amber-400/50"
          >
            <Camera className="size-6 shrink-0 text-amber-300" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Add photos of your motorbike</span>
              <span className="block text-[13px] text-r-fg/60">
                {bikeLeft} of 4 left.{" "}
                {me.bikePhotosDueAt
                  ? new Date(me.bikePhotosDueAt) < new Date()
                    ? "They are late. Please add them today."
                    : `Do it by ${bikePhotosDay(me.bikePhotosDueAt)}.`
                  : "Front, back and both sides."}
              </span>
            </span>
            <ChevronRight className="size-5 text-r-fg/40" />
          </button>
        )}
        {newAgreement && (
          <button
            type="button"
            onClick={() => {
              setProfilePage("agreement");
              setTab("me");
            }}
            className="mt-3 flex w-full items-center gap-3 rounded-[22px] bg-r-card p-4 text-left ring-1 ring-leaf/40"
          >
            <FileText className="size-6 shrink-0 text-leaf" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Your rider agreement is ready</span>
              <span className="block text-[13px] text-r-fg/55">Read it and keep a copy. Nothing to sign.</span>
            </span>
            <ChevronRight className="size-5 text-r-fg/40" />
          </button>
        )}
        {(alerts === "off" || alerts === "busy") && (
          <button
            type="button"
            onClick={turnOnAlerts}
            disabled={alerts === "busy"}
            className="mt-3 flex w-full items-center gap-3 rounded-[22px] bg-r-card p-4 text-left ring-1 ring-leaf/40"
          >
            <BellRing className="size-6 shrink-0 text-leaf" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Turn on order alerts</span>
              <span className="block text-[13px] text-r-fg/55">Get new orders on your lock screen, even when the app is closed.</span>
            </span>
            {alerts === "busy" && <Loader2 className="size-5 animate-spin" />}
          </button>
        )}
        {blocked && (
          <p className="mt-3 rounded-2xl bg-amber-400/10 p-3 text-[13px] text-amber-200">
            Location is off. Allow location for Parcela Rider in your phone settings so the map can guide you and we can send you nearby orders.
          </p>
        )}
        {alerts === "blocked" && (
          <p className="mt-3 rounded-2xl bg-amber-400/10 p-3 text-[13px] text-amber-200">
            Order alerts are blocked. Allow notifications for Parcela Rider in your phone settings so you don&apos;t miss orders.
          </p>
        )}

        {/* The one thing that matters most: online or not. Stays in view while scrolling. */}
        <div className="sticky top-0 z-20 -mx-4 mt-2 bg-r-app px-4 pb-2 pt-3">
          <div className={cn("flex min-h-[156px] items-center gap-2 overflow-hidden rounded-[26px] py-4 pl-2 pr-5", me.online ? "bg-[#ffd23f]" : "bg-leaf")}>
            <BoxesArt className="w-[42%] shrink-0" />
            <div className={cn("min-w-0 flex-1", me.online ? "text-[#1a1300]" : "text-r-onleaf")}>
              <p className={cn("flex items-center gap-1.5 text-sm", me.online ? "text-[#1a1300]/65" : "text-r-onleaf/65")}>
                <span className={cn("size-2 rounded-full", me.online ? "animate-pulse bg-[#1a1300]" : "bg-r-onleaf/40")} />
                {me.online ? "You're online" : "You're offline"}
              </p>
              <p className="font-display mt-1 text-[1.65rem] font-semibold leading-[1.1]">
                {active.length
                  ? `${active.length} order${active.length > 1 ? "s" : ""} to do`
                  : offers.length
                    ? `${offers.length} new request${offers.length > 1 ? "s" : ""}`
                    : me.online
                      ? "Finding orders"
                      : "Ready to ride?"}
              </p>
              <button
                type="button"
                onClick={switchOnline}
                disabled={switching || !canGoOnline || (!me.online && over)}
                className={cn(
                  "mt-3.5 inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-50",
                  me.online ? "bg-[#1a1300] text-[#ffd23f]" : "bg-white text-r-onleaf",
                )}
              >
                {switching ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4" strokeWidth={2.4} />}
                {me.online ? "Go offline" : "Go online"}
              </button>
            </div>
          </div>
          {!canGoOnline && <p className="mt-2 px-1 text-sm text-amber-200">Your account is paused. Call Parcela to start riding again.</p>}
          {canGoOnline && over && !me.online && (
            <p className="mt-2 px-1 text-sm text-amber-200">Hand in your cash first. You&apos;re at the GHS {cashLimit} limit.</p>
          )}
        </div>

        {problem && <p className="mt-3 rounded-2xl bg-rose-500/10 p-3 text-[14px] text-rose-200">{problem}</p>}

        {waiting.length > 0 && (
          <button
            type="button"
            onClick={() => setTab("find")}
            className="mt-3 flex w-full items-center gap-3 rounded-[22px] bg-r-card p-4 text-left ring-2 ring-leaf/60"
          >
            <BellRing className="size-6 shrink-0 text-leaf" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">
                {waiting.length} delivery request{waiting.length > 1 ? "s" : ""} waiting
              </span>
              <span className="block text-[13px] text-r-fg/55">Tap to see {waiting.length > 1 ? "them" : "it"}, nearest first.</span>
            </span>
            <ChevronRight className="size-5 text-r-fg/40" />
          </button>
        )}

        {jobs === null ? (
          <div className="mt-6 flex justify-center">
            <Loader2 className="size-7 animate-spin text-leaf" />
          </div>
        ) : (
          active.length > 0 && (
            <>
              <p className="font-display mt-4 text-lg font-semibold">Your orders</p>
              <ul className="mt-2 divide-y divide-white/[0.06] rounded-3xl bg-r-card px-4 ring-2 ring-leaf/50">
                {active.map((j) => (
                  <OrderRow
                    key={j.id}
                    job={j}
                    onOpen={() => {
                      setFocus(j.id);
                      setDash(false);
                    }}
                  />
                ))}
              </ul>
            </>
          )
        )}

        <div className="mt-5 grid grid-cols-4 gap-2">
          {[
            { label: "Find", icon: Search, onClick: () => setTab("find") },
            { label: "Orders", icon: ListChecks, onClick: () => setTab("orders") },
            { label: "Wallet", icon: Wallet, onClick: () => setTab("wallet") },
            { label: "Help", icon: MessageCircle, onClick: () => window.open(help, "_blank", "noopener") },
          ].map(({ label, icon: Icon, onClick }) => (
            <button key={label} type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 text-[13px] text-r-fg/75">
              <span className="flex size-14 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
                <Icon className="size-[22px]" strokeWidth={1.9} />
              </span>
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setTab("wallet")} className="rounded-3xl bg-r-card p-4 text-left ring-1 ring-white/[0.07]">
            <p className="text-sm text-r-fg/55">Earned today</p>
            <p className="font-display mt-1 text-2xl font-semibold text-leaf">{money(earnedToday)}</p>
            <p className="mt-0.5 text-sm text-r-fg/55">
              {todayEarnings.length} deliver{todayEarnings.length === 1 ? "y" : "ies"}
            </p>
          </button>
          <button type="button" onClick={() => setTab("wallet")} className="rounded-3xl bg-r-card p-4 text-left ring-1 ring-white/[0.07]">
            <p className="text-sm text-r-fg/55">Wallet</p>
            <p className={cn("font-display mt-1 text-2xl font-semibold", (wallet?.balance ?? 0) < 0 ? "text-rose-300" : "text-sky-300")}>
              {wallet ? money(wallet.balance) : "—"}
            </p>
            <p className="mt-0.5 text-sm text-r-fg/55">{(wallet?.balance ?? 0) < 0 ? "You owe Parcela" : "Ready to withdraw"}</p>
          </button>
        </div>

        <div className="mt-3 rounded-3xl bg-r-card p-4 ring-1 ring-white/[0.07]">
          <div className="flex items-center justify-between">
            <p className="font-display font-bold">Cash you&apos;re holding</p>
            <p className="font-display font-bold">
              {money(cashHeld)} <span className="font-body text-sm font-normal text-r-fg/45">/ {cashLimit}</span>
            </p>
          </div>
          {cashHeld > 0 ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-sm text-r-fg/60">Hand in within 24 hours</p>
              <button type="button" onClick={() => setTab("wallet")} className="min-h-11 shrink-0 rounded-xl bg-r-card2 px-4 text-sm font-bold">
                Hand in
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-r-fg/55">Nothing to hand in</p>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="font-display text-lg font-semibold">Recent deliveries</p>
          <button type="button" onClick={() => setTab("orders")} className="text-sm font-medium text-leaf">
            See all
          </button>
        </div>
        {finished.filter(matches).length === 0 ? (
          <p className="mt-2 rounded-3xl bg-r-card p-4 text-sm text-r-fg/55">
            {q ? `No delivery matches “${query}”.` : "Your finished deliveries will show here."}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[0.06] rounded-3xl bg-r-card px-4 ring-1 ring-white/[0.07]">
            {(q ? finished.filter(matches) : finished.slice(0, 3)).map((j) => (
              <OrderRow key={j.id} job={j} />
            ))}
          </ul>
        )}

        {due.length > 0 && (
          <div className="mt-5">
            <p className="px-1 text-[13px] font-medium text-r-fg/45">Needs your attention</p>
            <ul className="mt-2 space-y-2">
              {due.map((d) => (
                <li key={d.label}>
                  <a
                    href={whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I need to update my ${d.label.toLowerCase()}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center gap-3 rounded-3xl bg-amber-400/10 p-3.5 text-left ring-1 ring-amber-400/25"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                      <AlertTriangle className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-display block font-bold text-amber-100">{d.label}</span>
                      <span className="block text-sm text-amber-100/80">{d.note}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-amber-100/50" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      {current ? (
        <div className="min-h-0 flex-1">{page}</div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{page}</div>
          <TabBar
            tab={tab}
            setTab={(t) => {
              // Tapping Home while an order is open goes back to the delivery screen.
              if (t === "home" && tab === "home") setDash(false);
              setTab(t);
            }}
            owed={(wallet?.balance ?? 0) < 0}
            active={active.length}
          />
        </>
      )}
      <IncomingRequest offer={popup} rider={riderAt} onAccept={acceptOffer} onDecline={declineOffer} onTimeout={dismiss} />
      <SideMenu
        me={me}
        open={menu}
        tab={tab}
        help={help}
        onClose={() => setMenu(false)}
        onGo={(t) => {
          setTab(t);
          setMenu(false);
        }}
        onLogOut={() => {
          setMenu(false);
          onLogOut();
        }}
      />
    </div>
  );
}
