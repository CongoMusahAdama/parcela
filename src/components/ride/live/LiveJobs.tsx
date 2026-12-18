"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Banknote, BellRing, Bike, CheckCircle2, Smartphone, Wallet, Crosshair, Loader2, LocateOff, MapPin, Maximize2, MessageCircle, Minimize2, Navigation, Package, Phone, RefreshCw, Store } from "lucide-react";
import { locate } from "@/components/ride/places";
import { announce, type LatLng, type Route } from "@/components/ride/route";
import { whatsappLink } from "@/components/ride/support";
import { riderApi, type RiderJob, type RiderMe } from "@/lib/rider-api";
import { cn } from "@/lib/utils";
import { LiveProfile } from "./LiveProfile";
import { LiveWallet } from "./LiveWallet";
import { enableRiderPush, riderPushState, type RiderPushState } from "./rider-push";

const LiveMap = dynamic(() => import("@/components/ride/live/LiveMapInner").then((m) => m.LiveMapInner), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-[#1a1d1c]" />,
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
function JobMap({ job, rider, blocked, toShop }: { job: RiderJob; rider: LatLng | null; blocked: boolean; toShop: boolean }) {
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
            <a
              href={target?.exact ? directionsTo(target.at) : directions(toShop ? job.pickupAddress : job.dropoffAddress, toShop ? job.pickupArea : job.dropoffArea)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf"
            >
              <Navigation className="size-4" /> Start directions
            </a>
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
      <JobMap job={job} rider={rider} blocked={blocked} toShop={toShop} />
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
              <a href={directions(job.pickupAddress, job.pickupArea)} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-1.5 rounded-full bg-leaf px-3.5 text-[14px] font-semibold text-r-onleaf">
                <Navigation className="size-4" /> Directions
              </a>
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
              <a href={directions(job.dropoffAddress, job.dropoffArea)} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center gap-1.5 rounded-full bg-leaf px-3.5 text-[14px] font-semibold text-r-onleaf">
                <Navigation className="size-4" /> Directions
              </a>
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
export function LiveJobs({ me, onLogOut, onMe }: { me: RiderMe; onLogOut: () => void; onMe?: (m: RiderMe) => void }) {
  const [profile, setProfile] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [alerts, setAlerts] = useState<RiderPushState | "busy">("on");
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

  const active = (jobs ?? []).filter((j) => j.status !== "delivered" && j.status !== "cancelled");
  // Ask for location as soon as the rider is in the app, so the map works when an order comes.
  const { at: riderAt, blocked } = useRiderPosition(true);
  const done = (jobs ?? []).filter((j) => j.status === "delivered").slice(0, 20);
  const initials = me.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  const help = whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I need help.`);

  if (walletOpen) return <LiveWallet me={me} onBack={() => setWalletOpen(false)} />;
  if (profile) {
    return <LiveProfile me={me} onBack={() => setProfile(false)} onMe={(m) => onMe?.(m)} onLogOut={onLogOut} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-3">
          <button type="button" onClick={() => setProfile(true)} aria-label="Open my profile" className="flex min-w-0 flex-1 items-center gap-3 text-left">
          {me.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={me.photo} alt="" className="size-11 rounded-full object-cover" />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full bg-leaf/15 text-[15px] font-semibold text-leaf">{initials}</span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-r-fg/50">{me.code}</p>
            <p className="truncate text-[17px] font-semibold leading-tight">Hi, {me.firstName}</p>
          </div>
          </button>
          <button type="button" onClick={load} aria-label="Refresh" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <RefreshCw className={cn("size-[18px]", loading && "animate-spin")} />
          </button>
          <button type="button" onClick={() => setWalletOpen(true)} aria-label="My wallet" className="flex size-10 items-center justify-center rounded-full bg-leaf text-r-onleaf">
            <Wallet className="size-[18px]" />
          </button>
          <a href={help} target="_blank" rel="noopener noreferrer" aria-label="Help on WhatsApp" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <MessageCircle className="size-[18px]" />
          </a>
        </header>

        {(alerts === "off" || alerts === "busy") && (
          <button
            type="button"
            onClick={turnOnAlerts}
            disabled={alerts === "busy"}
            className="mt-5 flex w-full items-center gap-3 rounded-[22px] bg-leaf p-4 text-left text-r-onleaf"
          >
            <BellRing className="size-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Turn on order alerts</span>
              <span className="block text-[13px] opacity-80">Get new orders on your lock screen, even when the app is closed.</span>
            </span>
            {alerts === "busy" && <Loader2 className="size-5 animate-spin" />}
          </button>
        )}
        {blocked && (
          <p className="mt-5 rounded-2xl bg-amber-400/10 p-3 text-[13px] text-amber-200">
            Location is off. Allow location for Parcela Rider in your phone settings so the map can guide you and we can send you nearby orders.
          </p>
        )}
        {alerts === "blocked" && (
          <p className="mt-5 rounded-2xl bg-amber-400/10 p-3 text-[13px] text-amber-200">
            Order alerts are blocked. Allow notifications for Parcela Rider in your phone settings so you don&apos;t miss orders.
          </p>
        )}

        <h1 className="font-display mt-6 text-[1.5rem] font-semibold">Your orders</h1>
        {problem && <p className="mt-3 rounded-2xl bg-rose-500/10 p-3 text-[14px] text-rose-200">{problem}</p>}

        {jobs === null ? (
          <div className="mt-10 flex justify-center">
            <Loader2 className="size-7 animate-spin text-leaf" />
          </div>
        ) : active.length === 0 ? (
          <div className="mt-4 rounded-[24px] bg-r-card p-6 text-center ring-1 ring-white/[0.06]">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-leaf/15 text-leaf">
              <Bike className="size-7" />
            </span>
            <p className="mt-3 text-[16px] font-semibold">No orders right now</p>
            <p className="mt-1 text-[14px] text-r-fg/55">When the team gives you an order, it shows here and on your lock screen.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {active.map((j) => (
              <JobCard key={j.id} job={j} rider={riderAt} blocked={blocked} onMove={(s) => move(j, s)} onRefresh={load} />
            ))}
          </div>
        )}

        {done.length > 0 && (
          <>
            <h2 className="mt-8 px-1 text-[13px] font-medium text-r-fg/45">Delivered</h2>
            <ul className="mt-2 overflow-hidden rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
              {done.map((j, i) => (
                <li key={j.id} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-white/[0.05]")}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">
                      {j.pickupArea} → {j.dropoffArea}
                    </span>
                    <span className="block text-[12px] text-r-fg/45">
                      #{j.reference} · {when(j.updatedAt)}
                    </span>
                  </span>
                  <span className="text-[14px] font-semibold text-leaf">{j.riderShare != null ? money(j.riderShare) : "Delivered"}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
