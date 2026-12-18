"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bike, Loader2, LogOut, MapPin, MessageCircle, Navigation, Package, Phone, RefreshCw, Store } from "lucide-react";
import { announce } from "@/components/ride/route";
import { whatsappLink } from "@/components/ride/support";
import { riderApi, type RiderJob, type RiderMe } from "@/lib/rider-api";
import { cn } from "@/lib/utils";

const directions = (address: string, area: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address}, ${area}, Ghana`)}`;
const tel = (p: string) => `tel:${p.replace(/\s/g, "")}`;
const money = (n: number | null) => (n == null ? "—" : `GHS ${n.toFixed(2)}`);
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One assigned order, with the next thing to do. */
function JobCard({ job, onMove }: { job: RiderJob; onMove: (status: "picked_up" | "delivered") => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const toShop = job.status === "new" || job.status === "confirmed";
  const move = async (s: "picked_up" | "delivered") => {
    setBusy(true);
    await onMove(s);
    setBusy(false);
  };
  return (
    <article className="overflow-hidden rounded-[24px] bg-r-card ring-1 ring-white/[0.07]">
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
export function LiveJobs({ me, onLogOut }: { me: RiderMe; onLogOut: () => void }) {
  const [jobs, setJobs] = useState<RiderJob[] | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);
  const known = useRef<Set<string> | null>(null);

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
  const done = (jobs ?? []).filter((j) => j.status === "delivered").slice(0, 20);
  const initials = me.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  const help = whatsappLink(`Hello Parcela, I'm ${me.name} (${me.code}). I need help.`);

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-3">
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
          <button type="button" onClick={load} aria-label="Refresh" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <RefreshCw className={cn("size-[18px]", loading && "animate-spin")} />
          </button>
          <a href={help} target="_blank" rel="noopener noreferrer" aria-label="Help on WhatsApp" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <MessageCircle className="size-[18px]" />
          </a>
          <button type="button" onClick={onLogOut} aria-label="Log out" className="flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <LogOut className="size-[18px]" />
          </button>
        </header>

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
            <p className="mt-1 text-[14px] text-r-fg/55">When the team gives you an order, it shows here and you&apos;ll get an SMS. Keep this app open.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {active.map((j) => (
              <JobCard key={j.id} job={j} onMove={(s) => move(j, s)} />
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
