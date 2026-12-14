"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, BellOff, BellRing, Bike, CheckCircle2, Loader2, Package, PackageCheck, XCircle } from "lucide-react";
import { buildSampleOrders } from "@/lib/delivery-samples";
import { listDeliveryOrdersApi, type DeliveryOrderRow, type DeliveryStatus } from "@/lib/platform-api";
import { formatPlatformWhenRelative } from "@/lib/platform-demo";
import { enablePush, getPushState, OPEN_ORDER_EVENT, registerPlatformServiceWorker, type PushState } from "@/lib/platform-push";
import { cn } from "@/lib/utils";

const SEEN_KEY = "parcela-bell-seen-at";
const REFRESH_MS = 30_000;
const DELIVERIES = "/platform/deliveries";

const STATUS: Record<DeliveryStatus, { label: string; icon: typeof Package; tone: string }> = {
  new: { label: "New order", icon: Package, tone: "bg-amber-100 text-amber-700" },
  confirmed: { label: "Confirmed", icon: CheckCircle2, tone: "bg-sky-100 text-sky-700" },
  picked_up: { label: "On the way", icon: Bike, tone: "bg-violet-100 text-violet-700" },
  delivered: { label: "Delivered", icon: PackageCheck, tone: "bg-emerald-100 text-emerald-700" },
  cancelled: { label: "Cancelled", icon: XCircle, tone: "bg-stone-100 text-stone-500" },
};

/**
 * Header bell: every delivery order that came in (the same orders the phone
 * gets push notifications for). The red count is orders still waiting to be
 * confirmed; a dot marks orders that arrived since the bell was last opened.
 */
export function PlatformOrderBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [orders, setOrders] = useState<DeliveryOrderRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(0);
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const rows = await listDeliveryOrdersApi();
      // Localhost with an empty database: show the same sample orders as the Deliveries page.
      setOrders(rows.length === 0 && process.env.NODE_ENV === "development" ? buildSampleOrders() : rows);
    } catch {
      /* keep the last list */
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    setSeenAt(Number(window.localStorage.getItem(SEEN_KEY) ?? 0));
    void load();
    void registerPlatformServiceWorker().then(() => getPushState().then(setPush));
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), REFRESH_MS);
    const onSw = (e: MessageEvent) => e.data?.type === "parcela-refresh-deliveries" && void load();
    const onVisible = () => document.visibilityState === "visible" && void load();
    navigator.serviceWorker?.addEventListener("message", onSw);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      navigator.serviceWorker?.removeEventListener("message", onSw);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => boxRef.current && !boxRef.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const waiting = orders.filter((o) => o.status === "new").length;
  const recent = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  const unread = orders.filter((o) => new Date(o.createdAt).getTime() > seenAt).length;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      void load();
    } else {
      // Closing marks everything as seen (keeps the dots visible while the panel is open).
      const now = Date.now();
      window.localStorage.setItem(SEEN_KEY, String(now));
      setSeenAt(now);
    }
  }

  function openOrder(id: string) {
    setOpen(false);
    const now = Date.now();
    window.localStorage.setItem(SEEN_KEY, String(now));
    setSeenAt(now);
    if (pathname === DELIVERIES) window.dispatchEvent(new CustomEvent(OPEN_ORDER_EVENT, { detail: id }));
    else router.push(`${DELIVERIES}?order=${encodeURIComponent(id)}`);
  }

  async function turnOnAlerts() {
    setPushBusy(true);
    try {
      setPush(await enablePush());
    } catch {
      setPush(await getPushState());
    } finally {
      setPushBusy(false);
    }
  }

  const pushLine: Record<PushState, string> = {
    on: "Push alerts are on for this device.",
    off: "Push alerts are off on this device.",
    blocked: "Notifications are blocked in this browser's settings.",
    "needs-install": "On iPhone, add Parcela Orders to the Home Screen first.",
    unsupported: "This browser can't show push alerts.",
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        className={cn(
          "relative flex size-10 items-center justify-center rounded-xl border bg-white text-stone-700 transition-colors hover:border-stone-300",
          open ? "border-stone-300" : "border-stone-200",
        )}
        aria-label={waiting ? `Notifications, ${waiting} orders waiting to be confirmed` : "Notifications"}
        aria-expanded={open}
      >
        {waiting > 0 ? <BellRing className="size-5" /> : <Bell className="size-5" />}
        {waiting > 0 && (
          <span className="font-display absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {waiting > 99 ? "99+" : waiting}
          </span>
        )}
        {waiting === 0 && unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-rose-600 ring-2 ring-white" />}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <div>
              <p className="font-display text-sm font-bold text-stone-900">Notifications</p>
              <p className="font-body text-[11px] text-stone-500">
                {waiting > 0 ? `${waiting} order${waiting === 1 ? "" : "s"} waiting to be confirmed` : "No orders waiting"}
              </p>
            </div>
            {unread > 0 && (
              <span className="font-display rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">{unread} new</span>
            )}
          </div>

          <ul className="max-h-[60vh] divide-y divide-stone-100 overflow-y-auto">
            {!loaded ? (
              <li className="font-body flex items-center gap-2 px-4 py-6 text-xs text-stone-500">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </li>
            ) : recent.length === 0 ? (
              <li className="font-body px-4 py-8 text-center text-xs text-stone-500">No orders yet. New ones show up here.</li>
            ) : (
              recent.map((o) => {
                const meta = STATUS[o.status];
                const Icon = meta.icon;
                const isNew = new Date(o.createdAt).getTime() > seenAt;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => openOrder(o.id)}
                      className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-stone-50", isNew && "bg-amber-50/40")}
                    >
                      <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", meta.tone)}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-display truncate text-xs font-bold text-stone-900">
                            {o.status === "new" ? "New order" : meta.label} · {o.reference}
                          </span>
                          <span className="font-body shrink-0 text-[10px] text-stone-400">{formatPlatformWhenRelative(o.createdAt)}</span>
                        </span>
                        <span className="font-body block truncate text-xs text-stone-600">
                          {o.businessName}: {o.pickupArea} → {o.dropoffArea}
                        </span>
                        <span className="font-body block truncate text-[11px] text-stone-400">{o.item}</span>
                      </span>
                      {isNew && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-600" aria-label="New" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <div className="space-y-2 border-t border-stone-100 bg-stone-50 px-4 py-3">
            {push && (
              <div className="flex items-center justify-between gap-2">
                <p className="font-body flex items-center gap-1.5 text-[11px] text-stone-600">
                  {push === "on" ? <BellRing className="size-3.5 text-emerald-600" /> : <BellOff className="size-3.5 text-stone-400" />}
                  {pushLine[push]}
                </p>
                {push === "off" && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void turnOnAlerts()}
                    className="font-display inline-flex shrink-0 items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
                  >
                    {pushBusy && <Loader2 className="size-3 animate-spin" />}
                    Turn on
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push(DELIVERIES);
              }}
              className="font-display w-full rounded-lg border border-stone-200 bg-white py-2 text-xs font-bold text-stone-700 hover:border-stone-300"
            >
              See all deliveries
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
