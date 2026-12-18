"use client";

import dynamic from "next/dynamic";
import { AlertTriangle, ArrowDownToLine, ArrowUpRight, ArrowLeft, Banknote, BadgeCheck, CornerUpLeft, MapPin, Package, Store } from "lucide-react";
import type { LatLng } from "@/components/ride/route";
import { cn } from "@/lib/utils";
import { Mark } from "@/components/ride/ui";
import { NEW_ORDER, earning, money, type Notif, type NotifKind } from "@/components/ride/mock";

const KIND: Record<NotifKind, { icon: typeof Package; tone: string }> = {
  order: { icon: Package, tone: "bg-leaf text-r-onleaf" },
  earning: { icon: ArrowDownToLine, tone: "bg-leaf/15 text-leaf" },
  cash: { icon: Banknote, tone: "bg-amber-400/15 text-amber-300" },
  document: { icon: AlertTriangle, tone: "bg-amber-400/15 text-amber-300" },
  withdrawal: { icon: ArrowUpRight, tone: "bg-white/[0.07] text-r-fg/80" },
  approved: { icon: BadgeCheck, tone: "bg-leaf/15 text-leaf" },
};

/** Everything the rider was notified about, newest first. */
export function NotificationsScreen({
  items,
  onBack,
  onOpen,
  onReadAll,
}: {
  items: Notif[];
  onBack: () => void;
  onOpen: (n: Notif) => void;
  onReadAll: () => void;
}) {
  const unread = items.filter((n) => n.unread).length;
  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <header className="relative flex shrink-0 items-center justify-between px-4 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.06]">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="font-display absolute left-1/2 -translate-x-1/2 text-xl font-semibold">Notifications</h1>
        <button type="button" onClick={onReadAll} disabled={!unread} className="text-sm font-medium text-leaf disabled:text-r-fg/30">
          Mark all read
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        {(["Today", "Earlier"] as const).map((day) => {
          const list = items.filter((n) => n.day === day);
          if (!list.length) return null;
          return (
            <section key={day} className="mt-3">
              <p className="px-1 text-[15px] font-semibold">{day}</p>
              <ul className="mt-2 divide-y divide-white/[0.06] rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
                {list.map((n) => {
                  const { icon: Icon, tone } = KIND[n.kind];
                  return (
                    <li key={n.id}>
                      <button type="button" onClick={() => onOpen(n)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left">
                        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tone)}>
                          <Icon className="size-5" strokeWidth={2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={cn("text-[15px] leading-snug", n.unread ? "font-semibold" : "font-medium text-r-fg/85")}>{n.title}</span>
                            <span className="shrink-0 pt-0.5 text-xs text-r-fg/40">{n.time}</span>
                          </span>
                          <span className="mt-0.5 block text-sm text-r-fg/55">{n.body}</span>
                        </span>
                        {n.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-leaf" aria-label="Unread" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Sample places for the lock-screen maps (Market Circle to Anaji). */
const PICKUP: LatLng = [4.8974, -1.7578];
const DROP: LatLng = [4.9172, -1.7897];
const RIDER_AT: LatLng = [4.8893, -1.7449];
const RIDER_ON_WAY: LatLng = [4.9061, -1.7726];

const RideMap = dynamic(() => import("@/components/ride/RideMapInner").then((m) => m.RideMapInner), {
  ssr: false,
  loading: () => <div className="size-full bg-white/[0.06]" />,
});

function LockClock() {
  const day = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <p className="text-[15px] font-medium text-white/75">{day}</p>
      <p className="font-display text-[5.2rem] font-semibold leading-none tracking-tight">9:41</p>
    </>
  );
}

function AppLine({ when }: { when: string }) {
  return (
    <span className="flex items-center gap-2 text-[12px] text-white/60">
      <Mark className="size-5 rounded-md" />
      <span className="font-semibold uppercase tracking-[0.06em]">Parcela</span>
      <span className="ml-auto">{when}</span>
    </span>
  );
}

/**
 * What a push notification looks like on the rider's locked phone: a new
 * order with a map of the trip, or the live card while delivering.
 */
export function LockScreenPreview({ onOpen, live = false }: { onOpen: () => void; live?: boolean }) {
  return (
    <div className="ride-keep-dark flex h-full min-h-0 flex-col items-center bg-[#101413] px-3 pt-12 text-white">
      <LockClock />

      <div className="mt-auto w-full space-y-2 pb-5">
        {live ? (
          /* Live card while delivering: next turn, map, time left */
          <button type="button" onClick={onOpen} className="block w-full overflow-hidden rounded-[24px] bg-[#1c211f] text-left ring-1 ring-white/10">
            <span className="block px-4 pt-3.5">
              <AppLine when="Live" />
            </span>
            <span className="mt-3 flex items-center gap-3 px-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-leaf text-r-onleaf">
                <CornerUpLeft className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-white/60">In 200 m</span>
                <span className="block truncate text-[17px] font-semibold leading-tight">Turn left onto Ako Adjei Avenue</span>
              </span>
            </span>
            <span className="relative mx-4 mt-3 block h-32 overflow-hidden rounded-2xl">
              <RideMap rider={RIDER_ON_WAY} pickup={PICKUP} drop={DROP} leg="drop" padding={[18, 18]} />
            </span>
            <span className="flex items-end justify-between px-4 pt-3">
              <span>
                <span className="block text-[13px] text-white/60">To {NEW_ORDER.customer}</span>
                <span className="font-display block text-xl font-semibold">
                  <span className="text-leaf">7 min</span> · 2.6 km
                </span>
              </span>
              <span className="text-[13px] text-white/60">Arrive 09:53</span>
            </span>
            <span className="mx-4 mb-4 mt-3 flex items-center gap-2">
              <Store className="size-4 shrink-0 text-white/50" />
              <span className="relative h-1.5 flex-1 rounded-full bg-white/15">
                <span className="absolute inset-y-0 left-0 w-[62%] rounded-full bg-leaf" />
                <span className="absolute left-[62%] top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#1c211f] bg-leaf" />
              </span>
              <MapPin className="size-4 shrink-0 text-leaf" />
            </span>
          </button>
        ) : (
          /* New order, expanded: map of the trip and quick answers */
          <div className="overflow-hidden rounded-[24px] bg-white/[0.12] backdrop-blur-xl">
            <button type="button" onClick={onOpen} className="block w-full px-3.5 pt-3.5 text-left">
              <AppLine when="now" />
              <span className="mt-1.5 block text-[15px] font-semibold">New order · {money(earning(NEW_ORDER.fee))} for you</span>
              <span className="block text-[14px] text-white/75">
                {NEW_ORDER.pickupArea} → {NEW_ORDER.dropArea} · {NEW_ORDER.km} km
              </span>
              <span className="relative mt-3 block h-36 overflow-hidden rounded-2xl">
                <RideMap rider={RIDER_AT} pickup={PICKUP} drop={DROP} leg="pickup" padding={[18, 18]} />
              </span>
            </button>
            <span className="mt-3 grid grid-cols-2 border-t border-white/10 text-[15px] font-semibold">
              <button type="button" className="h-12 border-r border-white/10 text-white/70">
                Decline
              </button>
              <button type="button" onClick={onOpen} className="h-12 text-leaf">
                Accept
              </button>
            </span>
          </div>
        )}
        <div className="mx-3 rounded-[20px] bg-white/[0.07] px-3.5 py-2.5 text-[13px] text-white/60">
          <span className="font-semibold text-white/80">Parcela</span> · Hand in GHS 85.00 today
        </div>
      </div>
    </div>
  );
}
