"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Banknote,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  House,
  ListChecks,
  Loader2,
  LocateOff,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  MessageCircle,
  Minimize2,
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
import { locate } from "@/components/ride/places";
import { announce, type LatLng, type Route } from "@/components/ride/route";
import { whatsappLink } from "@/components/ride/support";
import { riderApi, type RiderJob, type RiderMe, type RiderOffer, type RiderWallet } from "@/lib/rider-api";
import { cn } from "@/lib/utils";
import { LiveNavigate } from "./LiveNavigate";
import { LiveProfile } from "./LiveProfile";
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
function usePlaces(job: RiderJob) {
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

/** Map for the order: small in the card, or full screen. */
function JobMap({
  job,
  rider,
  blocked,
  toShop,
  nav,
  onNav,
}: {
  job: RiderJob;
  rider: LatLng | null;
  blocked: boolean;
  toShop: boolean;
  nav: boolean;
  onNav: (on: boolean) => void;
}) {
  const { pickup, drop } = usePlaces(job);
  const [route, setRoute] = useState<Route | null>(null);
  const [recenter, setRecenter] = useState(0);
  const [full, setFull] = useState(false);
  const target = toShop ? pickup : drop;
  const onRoute = useCallback((r: Route) => setRoute(r), []);

  const map = (
    <LiveMap rider={rider} pickup={pickup?.at ?? null} drop={drop?.at ?? null} leg={toShop ? "pickup" : "drop"} recenter={recenter} onRoute={onRoute} />
  );
  const chips = (
    <>
      <div className="pointer-events-none absolute left-3 top-3 z-[600] flex flex-col items-start gap-1.5">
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
      <div className="absolute bottom-3 right-3 z-[600] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setRecenter((n) => n + 1)}
          aria-label="Re-centre map"
          className="flex size-10 items-center justify-center rounded-full bg-[#0e100f]/90 text-white ring-1 ring-white/10"
        >
          <Crosshair className="size-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => setFull((v) => !v)}
          aria-label={full ? "Smaller map" : "Full screen map"}
          className="flex size-10 items-center justify-center rounded-full bg-[#0e100f]/90 text-white ring-1 ring-white/10"
        >
          {full ? <Minimize2 className="size-[18px]" /> : <Maximize2 className="size-[18px]" />}
        </button>
      </div>
    </>
  );

  if (nav) {
    return (
      <LiveNavigate
        rider={rider}
        blocked={blocked}
        pickup={pickup?.at ?? null}
        drop={drop?.at ?? null}
        leg={toShop ? "pickup" : "drop"}
        place={toShop ? job.businessName : job.customerName}
        address={toShop ? `${job.pickupAddress}, ${job.pickupArea}` : `${job.dropoffAddress}, ${job.dropoffArea}`}
        phone={toShop ? job.businessPhone : job.customerPhone}
        outsideHref={target?.exact ? directionsTo(target.at) : directions(toShop ? job.pickupAddress : job.dropoffAddress, toShop ? job.pickupArea : job.dropoffArea)}
        onExit={() => onNav(false)}
      />
    );
  }

  if (full) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-r-app">
        <div className="relative min-h-0 flex-1">
          {map}
          {chips}
        </div>
        <div className="space-y-3 bg-r-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-r-fg/45">{toShop ? "Pick up from" : "Deliver to"}</p>
          <p className="-mt-2 text-[17px] font-semibold">{toShop ? job.businessName : job.customerName}</p>
          <p className="-mt-2 text-[14px] text-r-fg/60">
            {toShop ? `${job.pickupAddress}, ${job.pickupArea}` : `${job.dropoffAddress}, ${job.dropoffArea}`}
          </p>
          <div className="flex gap-2">
            <a href={tel(toShop ? job.businessPhone : job.customerPhone)} className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/[0.08] text-[15px] font-medium">
              <Phone className="size-4" /> Call
            </a>
            <button
              type="button"
              onClick={() => {
                setFull(false);
                onNav(true);
              }}
              className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf"
            >
              <Navigation className="size-4" /> Start directions
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-56 overflow-hidden">
      {map}
      {chips}
    </div>
  );
}

const directionsTo = (at: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${at[0]},${at[1]}&travelmode=two-wheeler`;
const directions = (address: string, area: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address}, ${area}, Ghana`)}`;
const tel = (p: string) => `tel:${p.replace(/\s/g, "")}`;
const money = (n: number | null) => (n == null ? "—" : `GHS ${n.toFixed(2)}`);
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One assigned order, with the next thing to do. */
function JobCard({
  job,
  rider,
  blocked,
  onMove,
  onRefresh,
}: {
  job: RiderJob;
  rider: LatLng | null;
  blocked: boolean;
  onMove: (status: "picked_up" | "delivered") => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [payNote, setPayNote] = useState("");
  const [nav, setNav] = useState(false);
  const paid = job.paymentStatus === "paid";
  async function cash() {
    if (!job.price) return;
    if (!window.confirm(`Did ${job.customerName} give you GHS ${job.price} in cash?`)) return;
    setBusy(true);
    try {
      await riderApi.collectCash(job.id);
      announce(`Cash recorded. ${job.price} cedis.`);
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
  const toShop = job.status === "new" || job.status === "confirmed";
  const move = async (s: "picked_up" | "delivered") => {
    setBusy(true);
    await onMove(s);
    setBusy(false);
  };
  return (
    <article className="overflow-hidden rounded-[24px] bg-r-card ring-1 ring-white/[0.07]">
      <JobMap job={job} rider={rider} blocked={blocked} toShop={toShop} nav={nav} onNav={setNav} />
      <div className="flex items-center justify-between px-4 pt-4">
        <span className="text-[13px] text-r-fg/50">#{job.reference}</span>
        <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", toShop ? "bg-amber-400/15 text-amber-300" : "bg-leaf/15 text-leaf")}>
          {toShop ? "Go to pickup" : "On the way"}
        </span>
      </div>

      <div className="space-y-4 p-4">
        <div className={cn("rounded-2xl p-3.5", toShop ? "bg-r-card2" : "bg-white/[0.03]")}>
          <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-r-fg/45">
            <Store className="size-4" /> Pick up from
          </p>
          <p className="mt-1 text-[16px] font-semibold">{job.businessName}</p>
          <p className="text-[14px] text-r-fg/60">
            {job.pickupAddress}, {job.pickupArea}
          </p>
          {toShop && job.pickupCode && (
            <p className="mt-2 text-[14px]">
              Pickup code: <b className="font-display text-[1.2rem] tracking-[0.25em] text-leaf">{job.pickupCode}</b>
            </p>
          )}
          {toShop && (
            <div className="mt-3 flex gap-2">
              <a href={tel(job.businessPhone)} className="flex h-10 items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[14px] font-medium">
                <Phone className="size-4" /> Call shop
              </a>
              <button type="button" onClick={() => setNav(true)} className="flex h-10 items-center gap-1.5 rounded-full bg-leaf px-3.5 text-[14px] font-semibold text-r-onleaf">
                <Navigation className="size-4" /> Directions
              </button>
            </div>
          )}
        </div>

        <div className={cn("rounded-2xl p-3.5", !toShop ? "bg-r-card2" : "bg-white/[0.03]")}>
          <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-r-fg/45">
            <MapPin className="size-4" /> Deliver to
          </p>
          <p className="mt-1 text-[16px] font-semibold">{job.customerName}</p>
          <p className="text-[14px] text-r-fg/60">
            {job.dropoffAddress}, {job.dropoffArea}
          </p>
          {!toShop && (
            <div className="mt-3 flex gap-2">
              <a href={tel(job.customerPhone)} className="flex h-10 items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[14px] font-medium">
                <Phone className="size-4" /> Call customer
              </a>
              <button type="button" onClick={() => setNav(true)} className="flex h-10 items-center gap-1.5 rounded-full bg-leaf px-3.5 text-[14px] font-semibold text-r-onleaf">
                <Navigation className="size-4" /> Directions
              </button>
            </div>
          )}
        </div>

        {!toShop && (
          <div className={cn("rounded-2xl p-3.5 ring-1", paid ? "bg-leaf/10 ring-leaf/30" : "bg-amber-400/10 ring-amber-400/25")}>
            {paid ? (
              <p className="flex items-center gap-2 text-[15px] font-semibold text-leaf">
                <CheckCircle2 className="size-5" /> Paid{job.paymentMethod ? ` · ${job.paymentMethod === "cash" ? "cash" : job.paymentMethod === "card" ? "card" : "MoMo"}` : ""}
              </p>
            ) : job.price ? (
              <>
                <p className="text-[13px] text-r-fg/60">Customer pays</p>
                <p className="text-[1.4rem] font-semibold">GHS {job.price}</p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy} onClick={cash} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-r-card text-[14px] font-semibold ring-1 ring-white/10 disabled:opacity-50">
                    <Banknote className="size-4" /> Got cash
                  </button>
                  <button type="button" disabled={busy} onClick={payLink} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-r-card text-[14px] font-semibold ring-1 ring-white/10 disabled:opacity-50">
                    <Smartphone className="size-4" /> MoMo link
                  </button>
                </div>
                {payNote && <p className="mt-2 text-[13px] text-r-fg/70">{payNote}</p>}
              </>
            ) : (
              <p className="text-[14px] text-r-fg/70">No price on this order yet. Call Parcela before you collect any money.</p>
            )}
          </div>
        )}

        <p className="flex items-center gap-2 text-[14px] text-r-fg/65">
          <Package className="size-4 shrink-0" /> {job.item} · {job.size}
          {job.notes ? ` · ${job.notes}` : ""}
        </p>
      </div>

      <div className="border-t border-white/[0.06] p-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (toShop) return move("picked_up");
            if (window.confirm(`Mark ${job.reference} as delivered to ${job.customerName}?`)) return move("delivered");
          }}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-leaf text-[16px] font-semibold text-r-onleaf disabled:opacity-50"
        >
          {busy && <Loader2 className="size-5 animate-spin" />}
          {toShop ? "I've picked it up" : "Delivered"}
        </button>
      </div>
    </article>
  );
}

/** Home for approved riders: the orders the team assigned to them. */
type Tab = "home" | "orders" | "wallet" | "me";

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
            {STATUS_LABEL[job.status]}
          </span>
        </span>
      </button>
    </li>
  );
}

/** A new delivery waiting for a rider: Accept takes it, Decline hides it. */
function OfferCard({ offer, onAccept, onDecline }: { offer: RiderOffer; onAccept: () => Promise<void>; onDecline: () => Promise<void> }) {
  const [busy, setBusy] = useState<"" | "accept" | "decline">("");
  const run = async (what: "accept" | "decline") => {
    setBusy(what);
    try {
      await (what === "accept" ? onAccept() : onDecline());
    } finally {
      setBusy("");
    }
  };
  return (
    <article className="overflow-hidden rounded-[24px] bg-r-card ring-2 ring-leaf/60">
      <div className="flex items-center justify-between bg-leaf/15 px-4 py-2.5">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-leaf">
          <BellRing className="size-4" /> New delivery request
        </span>
        <span className="text-[12px] text-r-fg/50">{when(offer.createdAt)}</span>
      </div>
      <div className="space-y-3 p-4">
        {offer.earning != null && (
          <p className="font-display text-[1.6rem] font-semibold leading-none text-leaf">
            {offer.priceConfirmed ? "" : "About "}
            {money(offer.earning)} <span className="font-body text-[14px] font-normal text-r-fg/55">for you</span>
          </p>
        )}
        <div className="space-y-2.5">
          <p className="flex gap-2.5">
            <Store className="mt-0.5 size-4 shrink-0 text-r-fg/50" />
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">{offer.businessName}</span>
              <span className="block text-[13px] text-r-fg/60">
                {offer.pickupAddress}, {offer.pickupArea}
              </span>
            </span>
          </p>
          <p className="flex gap-2.5">
            <MapPin className="mt-0.5 size-4 shrink-0 text-leaf" />
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">{offer.dropoffArea}</span>
              <span className="block text-[13px] text-r-fg/60">{offer.dropoffAddress}</span>
            </span>
          </p>
        </div>
        <p className="flex flex-wrap gap-1.5 text-[12px]">
          <span className="rounded-full bg-white/[0.07] px-2.5 py-1">
            <Package className="mr-1 inline size-3.5 -translate-y-px" />
            {offer.item} · {offer.size}
          </span>
          {offer.payChoice && (
            <span className="rounded-full bg-white/[0.07] px-2.5 py-1">{offer.payChoice === "online" ? "Paid online" : "Customer pays on delivery"}</span>
          )}
        </p>
        {offer.notes && <p className="rounded-xl bg-white/[0.04] px-3 py-2 text-[13px] text-r-fg/70">Note: {offer.notes}</p>}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void run("decline")}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/[0.08] text-[15px] font-medium disabled:opacity-60"
          >
            {busy === "decline" ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />} Decline
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void run("accept")}
            className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-60"
          >
            {busy === "accept" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Accept
          </button>
        </div>
      </div>
    </article>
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
        if (fresh[0]) announce(`New order from ${fresh[0].businessName} in ${fresh[0].pickupArea}, to ${fresh[0].dropoffArea}.`);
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
      announce(status === "picked_up" ? `Picked up. Now deliver to ${job.customerName} in ${job.dropoffArea}.` : "Delivered. Well done.");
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
  const canGoOnline = me.status === "active";
  const goHome = () => setTab("home");

  let page: ReactNode;
  if (tab === "wallet") page = <LiveWallet me={me} onBack={goHome} />;
  else if (tab === "me") page = <LiveProfile me={me} onBack={goHome} onMe={(m) => onMe?.(m)} onLogOut={onLogOut} />;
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
                    <OrderRow key={j.id} job={j} onOpen={goHome} />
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

        {offers.length > 0 && (
          <div className="mt-3 space-y-3">
            {offers.map((o) => (
              <OfferCard key={o.id} offer={o} onAccept={() => acceptOffer(o)} onDecline={() => declineOffer(o)} />
            ))}
          </div>
        )}

        {jobs === null ? (
          <div className="mt-6 flex justify-center">
            <Loader2 className="size-7 animate-spin text-leaf" />
          </div>
        ) : (
          active.length > 0 && (
            <>
              <p className="font-display mt-4 text-lg font-semibold">Your orders</p>
              <div className="mt-2 space-y-3">
                {active.map((j) => (
                  <JobCard key={j.id} job={j} rider={riderAt} blocked={blocked} onMove={(s) => move(j, s)} onRefresh={load} />
                ))}
              </div>
            </>
          )
        )}

        <div className="mt-5 grid grid-cols-4 gap-2">
          {[
            { label: "Orders", icon: ListChecks, onClick: () => setTab("orders") },
            { label: "Wallet", icon: Wallet, onClick: () => setTab("wallet") },
            { label: "Hand in", icon: Banknote, onClick: () => setTab("wallet") },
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{page}</div>
      <TabBar tab={tab} setTab={setTab} owed={(wallet?.balance ?? 0) < 0} active={active.length} />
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
