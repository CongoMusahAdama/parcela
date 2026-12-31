"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CircleDollarSign,
  Clock,
  Loader2,
  MessageSquareText,
  Package,
  PackageCheck,
  RefreshCw,
  Star,
  Store,
  UserCheck,
  Wallet,
} from "lucide-react";
import {
  listBusinessesApi,
  listDeliveryOrdersApi,
  listRidersApi,
  smsLogApi,
  type DeliveryBusinessRow,
  type DeliveryOrderRow,
  type DeliveryRiderRow,
  type DeliveryStatus,
  type SmsLogView,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { cn } from "@/lib/utils";
import { SmsLogPanel } from "./overview/SmsLogPanel";

type Tab = "overview" | "sms";

const STATUS: Record<DeliveryStatus, { label: string; badge: string; bar: string }> = {
  new: { label: "New", badge: "bg-amber-100 text-amber-900", bar: "bg-amber-400" },
  confirmed: { label: "Confirmed", badge: "bg-sky-100 text-sky-900", bar: "bg-sky-500" },
  picked_up: { label: "On the way", badge: "bg-violet-100 text-violet-900", bar: "bg-violet-500" },
  delivered: { label: "Delivered", badge: "bg-emerald-100 text-emerald-900", bar: "bg-emerald-500" },
  cancelled: { label: "Cancelled", badge: "bg-stone-200 text-stone-700", bar: "bg-stone-400" },
};
const STATUS_ORDER: DeliveryStatus[] = ["new", "confirmed", "picked_up", "delivered", "cancelled"];
const OPEN: DeliveryStatus[] = ["new", "confirmed", "picked_up"];

const DAY_MS = 86_400_000;
const CHART_DAYS = 14;

const money = (n: number) => `GHS ${n.toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** One task for the team, with a button that goes straight to it. */
type ActionRow = { id: string; tone: "rose" | "amber" | "sky" | "violet"; what: string; detail: string; when: string | null; href: string; button: string };

/** Delivery overview: the whole delivery business on one page, plus the SMS log. */
export function PlatformDeliveryOverviewView() {
  const [tab, setTab] = useState<Tab>("overview");
  const [orders, setOrders] = useState<DeliveryOrderRow[] | null>(null);
  const [riders, setRiders] = useState<DeliveryRiderRow[]>([]);
  const [businesses, setBusinesses] = useState<DeliveryBusinessRow[]>([]);
  const [sms, setSms] = useState<SmsLogView | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [o, r, b, s] = await Promise.allSettled([listDeliveryOrdersApi(), listRidersApi(), listBusinessesApi(), smsLogApi()]);
    if (o.status === "fulfilled") setOrders(o.value);
    if (r.status === "fulfilled") setRiders(r.value);
    if (b.status === "fulfilled") setBusinesses(b.value);
    if (s.status === "fulfilled") setSms(s.value);
    const failed = [o, r, b, s].find((x) => x.status === "rejected") as PromiseRejectedResult | undefined;
    setProblem(failed ? (failed.reason instanceof Error ? failed.reason.message : "Some numbers couldn't load.") : "");
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const view = useMemo(() => summarise(orders ?? [], riders, businesses, sms), [orders, riders, businesses, sms]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-stone-900 sm:text-2xl">Delivery overview</h1>
          <p className="font-body mt-1 text-sm text-stone-600">Deliveries, riders, businesses, money and SMS at a glance.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-stone-100 p-1">
            {(["overview", "sms"] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn(
                  "font-display rounded-lg px-3.5 py-2 text-xs font-bold",
                  tab === t ? "bg-white text-stone-900 shadow-sm" : "text-stone-500",
                )}
              >
                {t === "overview" ? "Overview" : "SMS log"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh"
            className="inline-flex size-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          </button>
        </div>
      </div>

      {problem && <p className="font-body rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{problem}</p>}

      {tab === "sms" ? (
        <SmsLogPanel data={sms} problem={problem} />
      ) : orders === null && !problem ? (
        <div className="flex justify-center p-16">
          <Loader2 className="size-7 animate-spin text-stone-400" />
        </div>
      ) : (
        <>
          <MetricGrid view={view} />

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Deliveries, last 14 days" className="lg:col-span-2">
              <DailyChart days={view.days} />
            </Panel>
            <Panel title="By status">
              <StatusChart counts={view.byStatus} total={view.total} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Parcela's share, last 14 days" className="lg:col-span-2">
              <MoneyChart days={view.days} />
            </Panel>
            <Panel title="Top riders this week">
              <TopRiders rows={view.topRiders} />
            </Panel>
          </div>

          <Panel
            title="Needs your action"
            right={<span className="font-display rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800">{view.actions.length}</span>}
          >
            <ActionTable rows={view.actions} onSms={() => setTab("sms")} />
          </Panel>

          <Panel
            title="Latest deliveries"
            right={
              <Link href="/platform/deliveries" className="font-display inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                All deliveries <ArrowRight className="size-3.5" />
              </Link>
            }
          >
            <RecentTable rows={view.recent} />
          </Panel>
        </>
      )}
    </div>
  );
}

/* ------------------------------ numbers ------------------------------ */

function summarise(orders: DeliveryOrderRow[], riders: DeliveryRiderRow[], businesses: DeliveryBusinessRow[], sms: SmsLogView | null) {
  const today = startOfDay();
  const weekAgo = new Date(today.getTime() - 6 * DAY_MS);
  const inWeek = (iso: string | null) => !!iso && new Date(iso) >= weekAgo;
  const isToday = (iso: string | null) => !!iso && new Date(iso) >= today;
  const deliveredAt = (o: DeliveryOrderRow) => o.timeline.find((t) => t.status === "delivered")?.at ?? (o.status === "delivered" ? o.updatedAt : null);

  const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<DeliveryStatus, number>;
  for (const o of orders) byStatus[o.status] += 1;

  // Day buckets for the charts.
  const days = Array.from({ length: CHART_DAYS }, (_, i) => {
    const d = new Date(today.getTime() - (CHART_DAYS - 1 - i) * DAY_MS);
    return { key: dayKey(d), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), booked: 0, delivered: 0, share: 0 };
  });
  const dayIndex = new Map(days.map((d, i) => [d.key, i]));
  for (const o of orders) {
    const b = dayIndex.get(dayKey(new Date(o.createdAt)));
    if (b !== undefined) days[b]!.booked += 1;
    const at = deliveredAt(o);
    const dIdx = at ? dayIndex.get(dayKey(new Date(at))) : undefined;
    if (dIdx !== undefined) {
      days[dIdx]!.delivered += 1;
      days[dIdx]!.share += o.parcelaShare ?? 0;
    }
  }

  const delivered = orders.filter((o) => o.status === "delivered");
  const deliveredWeek = delivered.filter((o) => inWeek(deliveredAt(o)));
  const shareWeek = deliveredWeek.reduce((s, o) => s + (o.parcelaShare ?? 0), 0);
  const unpaid = delivered.filter((o) => o.paymentStatus !== "paid");
  const cashWithRiders = orders.filter((o) => o.cashWithRider && o.paymentStatus === "paid").reduce((s, o) => s + (o.price ?? 0), 0);
  const rated = orders.filter((o) => o.rating);
  const avgRating = rated.length ? rated.reduce((s, o) => s + (o.rating?.stars ?? 0), 0) / rated.length : null;
  const smsToday = (sms?.messages ?? []).filter((m) => isToday(m.at));

  // Riders' week: deliveries and rating.
  const riderWeek = new Map<string, { name: string; phone: string; count: number; stars: number[] }>();
  for (const o of deliveredWeek) {
    if (!o.riderPhone) continue;
    const row = riderWeek.get(o.riderPhone) ?? { name: o.riderName ?? "Rider", phone: o.riderPhone, count: 0, stars: [] };
    row.count += 1;
    if (o.rating) row.stars.push(o.rating.stars);
    riderWeek.set(o.riderPhone, row);
  }
  const topRiders = [...riderWeek.values()].sort((a, b) => b.count - a.count).slice(0, 5);

  // Things a person must do, most urgent first.
  const actions: ActionRow[] = [];
  for (const o of orders.filter((x) => x.status === "new" || (x.status === "confirmed" && !x.riderName))) {
    actions.push({
      id: `assign-${o.id}`,
      tone: "amber",
      what: o.status === "new" ? `New order ${o.reference}` : `No rider for ${o.reference}`,
      detail: `${o.businessName} · ${o.pickupArea} → ${o.dropoffArea}`,
      when: o.createdAt,
      href: `/platform/deliveries?order=${encodeURIComponent(o.id)}`,
      button: o.status === "new" ? "Confirm" : "Assign rider",
    });
  }
  for (const o of unpaid) {
    actions.push({
      id: `pay-${o.id}`,
      tone: "rose",
      what: `Not paid: ${o.reference}`,
      detail: `${o.customerName} · ${o.price ? money(o.price) : "no price set"}`,
      when: deliveredAt(o),
      href: `/platform/deliveries?order=${encodeURIComponent(o.id)}`,
      button: o.price ? "Record payment" : "Set price",
    });
  }
  for (const o of orders.filter((x) => x.rating && (x.rating.stars <= 2 || x.rating.problem))) {
    actions.push({
      id: `rate-${o.id}`,
      tone: "rose",
      what: o.rating?.problem ? `Problem reported: ${o.reference}` : `${o.rating?.stars}-star delivery: ${o.reference}`,
      detail: (o.rating?.problem ?? o.rating?.comment ?? `${o.customerName}, rider ${o.riderName ?? "?"}`).slice(0, 90),
      when: o.rating?.at ?? null,
      href: `/platform/deliveries?order=${encodeURIComponent(o.id)}`,
      button: "Open order",
    });
  }
  for (const r of riders) {
    const rider = (button: string, what: string, detail: string, when: string | null, tone: ActionRow["tone"]) =>
      actions.push({ id: `${button}-${r.id}`, tone, what, detail, when, href: `/platform/riders?rider=${encodeURIComponent(r.id)}`, button });
    if (r.status === "pending") rider("Review", `Rider application: ${r.name}`, `${r.code} · ${r.area}`, r.submittedAt ?? null, "sky");
    if (r.passwordResetRequestedAt) rider("Reset password", `Password reset: ${r.name}`, r.code, r.passwordResetRequestedAt, "violet");
    if (r.momoChangeRequestedAt) rider("Check MoMo", `New MoMo number: ${r.name}`, r.code, r.momoChangeRequestedAt, "violet");
    if (r.photoChangeRequestedAt) rider("Check picture", `New profile picture: ${r.name}`, r.code, r.photoChangeRequestedAt, "violet");
  }
  const smsFailed = smsToday.filter((m) => m.status === "failed").length;
  if (smsFailed) {
    actions.push({
      id: "sms-failed",
      tone: "rose",
      what: `${smsFailed} SMS not sent today`,
      detail: "Open the SMS log to see why.",
      when: null,
      href: "#sms",
      button: "SMS log",
    });
  }
  const rank = { rose: 0, amber: 1, sky: 2, violet: 3 };
  actions.sort((a, b) => rank[a.tone] - rank[b.tone] || new Date(b.when ?? 0).getTime() - new Date(a.when ?? 0).getTime());

  return {
    total: orders.length,
    byStatus,
    days,
    actions,
    topRiders,
    recent: [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 8),
    metrics: {
      today: orders.filter((o) => isToday(o.createdAt)).length,
      websiteToday: orders.filter((o) => isToday(o.createdAt) && o.source === "website").length,
      open: orders.filter((o) => OPEN.includes(o.status)).length,
      deliveredWeek: deliveredWeek.length,
      shareWeek,
      unpaidCount: unpaid.length,
      unpaidAmount: unpaid.reduce((s, o) => s + (o.price ?? 0), 0),
      cashWithRiders,
      ridersActive: riders.filter((r) => r.status === "active").length,
      ridersToReview: riders.filter((r) => r.status === "pending").length,
      businessesLive: businesses.filter((b) => b.status === "live").length,
      businessesSetup: businesses.filter((b) => b.status === "setting_up" || b.status === "lead").length,
      avgRating,
      ratedCount: rated.length,
      smsCredits: sms?.credits ?? null,
      smsToday: smsToday.length,
    },
  };
}

type View = ReturnType<typeof summarise>;

/* ------------------------------ pieces ------------------------------ */

const TONES = {
  emerald: "bg-emerald-50 ring-emerald-200 text-emerald-700 [&_.icon]:bg-emerald-600",
  sky: "bg-sky-50 ring-sky-200 text-sky-700 [&_.icon]:bg-sky-600",
  amber: "bg-amber-50 ring-amber-200 text-amber-700 [&_.icon]:bg-amber-500",
  violet: "bg-violet-50 ring-violet-200 text-violet-700 [&_.icon]:bg-violet-600",
  rose: "bg-rose-50 ring-rose-200 text-rose-700 [&_.icon]:bg-rose-600",
  teal: "bg-teal-50 ring-teal-200 text-teal-700 [&_.icon]:bg-teal-600",
  indigo: "bg-indigo-50 ring-indigo-200 text-indigo-700 [&_.icon]:bg-indigo-600",
  orange: "bg-orange-50 ring-orange-200 text-orange-700 [&_.icon]:bg-orange-500",
} as const;

function MetricGrid({ view }: { view: View }) {
  const m = view.metrics;
  const cards: { label: string; value: string | number; sub: string; tone: keyof typeof TONES; Icon: typeof Package; href: string }[] = [
    { label: "Orders today", value: m.today, sub: `${m.websiteToday} from websites`, tone: "sky", Icon: Package, href: "/platform/deliveries" },
    { label: "In progress", value: m.open, sub: "new, confirmed or on the way", tone: "amber", Icon: Clock, href: "/platform/deliveries" },
    { label: "Delivered this week", value: m.deliveredWeek, sub: "last 7 days", tone: "emerald", Icon: PackageCheck, href: "/platform/deliveries" },
    { label: "Parcela's share this week", value: money(m.shareWeek), sub: "from delivered orders", tone: "violet", Icon: CircleDollarSign, href: "/platform/revenue" },
    { label: "Not paid yet", value: m.unpaidCount, sub: m.unpaidCount ? `${money(m.unpaidAmount)} to collect` : "all delivered orders paid", tone: "rose", Icon: Wallet, href: "/platform/deliveries" },
    { label: "Active riders", value: m.ridersActive, sub: m.ridersToReview ? `${m.ridersToReview} to review` : "none waiting for review", tone: "teal", Icon: Bike, href: "/platform/riders" },
    { label: "Live businesses", value: m.businessesLive, sub: `${m.businessesSetup} setting up`, tone: "indigo", Icon: Store, href: "/platform/businesses" },
    {
      label: "Customer rating",
      value: m.avgRating ? `${m.avgRating.toFixed(1)} ★` : "—",
      sub: m.ratedCount ? `from ${m.ratedCount} ratings` : "no ratings yet",
      tone: "orange",
      Icon: Star,
      href: "/platform/deliveries",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => (
        <Link key={c.label} href={c.href} className={cn("group rounded-2xl p-4 ring-1 transition hover:shadow-md", TONES[c.tone])}>
          <div className="flex items-start justify-between gap-2">
            <p className="font-body text-xs font-medium">{c.label}</p>
            <span className="icon inline-flex size-8 shrink-0 items-center justify-center rounded-xl text-white">
              <c.Icon className="size-4" />
            </span>
          </div>
          <p className="font-display mt-2 text-2xl font-bold text-stone-900">{c.value}</p>
          <p className="font-body mt-0.5 truncate text-[11px] text-stone-600">{c.sub}</p>
        </Link>
      ))}
      <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-stone-900 px-4 py-3 text-white lg:col-span-4">
        <span className="font-display inline-flex items-center gap-2 text-sm font-bold">
          <MessageSquareText className="size-4 text-emerald-300" /> SMS
        </span>
        <span className="font-body text-xs text-stone-300">
          Credits left <b className="font-display text-white">{m.smsCredits ?? "—"}</b>
        </span>
        <span className="font-body text-xs text-stone-300">
          Sent today <b className="font-display text-white">{m.smsToday}</b>
        </span>
        <span className="font-body text-xs text-stone-300">
          Cash with riders <b className="font-display text-white">{money(m.cashWithRiders)}</b>
        </span>
      </div>
    </div>
  );
}

function Panel({ title, right, className, children }: { title: string; right?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-stone-200 bg-white", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-4 py-3">
        <h2 className="font-display text-sm font-bold text-stone-900">{title}</h2>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function DailyChart({ days }: { days: View["days"] }) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.booked, d.delivered)));
  return (
    <div>
      <div className="flex h-44 items-end gap-1 sm:gap-1.5">
        {days.map((d) => (
          <div key={d.key} className="group relative flex h-full flex-1 items-end justify-center gap-0.5">
            <div className="w-1/2 rounded-t bg-sky-400" style={{ height: `${(d.booked / max) * 100}%`, minHeight: d.booked ? 3 : 0 }} />
            <div className="w-1/2 rounded-t bg-emerald-500" style={{ height: `${(d.delivered / max) * 100}%`, minHeight: d.delivered ? 3 : 0 }} />
            <span className="font-body pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-md bg-stone-900 px-2 py-1 text-[10px] text-white group-hover:block">
              {d.label}: {d.booked} booked, {d.delivered} delivered
            </span>
          </div>
        ))}
      </div>
      <div className="font-body mt-1.5 flex justify-between text-[10px] text-stone-500">
        <span>{days[0]?.label}</span>
        <span>{days[Math.floor(days.length / 2)]?.label}</span>
        <span>Today</span>
      </div>
      <div className="font-body mt-3 flex gap-4 text-xs text-stone-600">
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-sky-400" /> Booked</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-emerald-500" /> Delivered</span>
      </div>
    </div>
  );
}

function MoneyChart({ days }: { days: View["days"] }) {
  const max = Math.max(1, ...days.map((d) => d.share));
  const total = days.reduce((s, d) => s + d.share, 0);
  const w = 100 / Math.max(1, days.length - 1);
  const points = days.map((d, i) => `${i * w},${40 - (d.share / max) * 36}`).join(" ");
  return (
    <div>
      <p className="font-display text-2xl font-bold text-violet-700">{money(total)}</p>
      <p className="font-body text-xs text-stone-500">in the last 14 days</p>
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" className="mt-3 h-32 w-full overflow-visible">
        <polygon points={`0,42 ${points} 100,42`} className="fill-violet-100" />
        <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" className="stroke-violet-600" strokeWidth={2.5} strokeLinejoin="round" />
      </svg>
      <div className="font-body mt-1.5 flex justify-between text-[10px] text-stone-500">
        <span>{days[0]?.label}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function StatusChart({ counts, total }: { counts: Record<DeliveryStatus, number>; total: number }) {
  if (!total) return <p className="font-body py-10 text-center text-sm text-stone-500">No deliveries yet.</p>;
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-stone-100">
        {STATUS_ORDER.map((s) => (counts[s] ? <div key={s} className={STATUS[s].bar} style={{ width: `${(counts[s] / total) * 100}%` }} /> : null))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {STATUS_ORDER.map((s) => (
          <li key={s} className="flex items-center gap-2.5">
            <i className={cn("size-2.5 rounded-full", STATUS[s].bar)} />
            <span className="font-body flex-1 text-sm text-stone-700">{STATUS[s].label}</span>
            <span className="font-display text-sm font-bold text-stone-900">{counts[s]}</span>
            <span className="font-body w-10 text-right text-xs text-stone-500">{Math.round((counts[s] / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TopRiders({ rows }: { rows: View["topRiders"] }) {
  if (!rows.length) return <p className="font-body py-10 text-center text-sm text-stone-500">No deliveries this week yet.</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.phone}>
          <div className="flex items-center gap-2">
            <span className="font-display inline-flex size-6 items-center justify-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">{i + 1}</span>
            <span className="font-body flex-1 truncate text-sm text-stone-800">{r.name}</span>
            {r.stars.length > 0 && (
              <span className="font-body text-xs text-orange-600">★ {(r.stars.reduce((a, b) => a + b, 0) / r.stars.length).toFixed(1)}</span>
            )}
            <span className="font-display text-sm font-bold text-stone-900">{r.count}</span>
          </div>
          <div className="mt-1 ml-8 h-1.5 rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-teal-500" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const ACTION_TONE: Record<ActionRow["tone"], { dot: string; button: string }> = {
  rose: { dot: "bg-rose-500", button: "bg-rose-600 hover:bg-rose-700" },
  amber: { dot: "bg-amber-400", button: "bg-amber-500 hover:bg-amber-600" },
  sky: { dot: "bg-sky-500", button: "bg-sky-600 hover:bg-sky-700" },
  violet: { dot: "bg-violet-500", button: "bg-violet-600 hover:bg-violet-700" },
};

function ActionTable({ rows, onSms }: { rows: ActionRow[]; onSms: () => void }) {
  if (!rows.length) {
    return (
      <p className="font-body flex items-center justify-center gap-2 py-8 text-sm text-emerald-700">
        <UserCheck className="size-4" /> Nothing waiting. All caught up.
      </p>
    );
  }
  return (
    <ul className="-my-2 divide-y divide-stone-100">
      {rows.slice(0, 15).map((r) => (
        <li key={r.id} className="flex items-center gap-3 py-3">
          <i className={cn("size-2.5 shrink-0 rounded-full", ACTION_TONE[r.tone].dot)} />
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-sm font-bold text-stone-900">{r.what}</p>
            <p className="font-body truncate text-xs text-stone-500">
              {r.detail}
              {r.when ? ` · ${formatPlatformWhen(r.when)}` : ""}
            </p>
          </div>
          {r.href === "#sms" ? (
            <button
              type="button"
              onClick={onSms}
              className={cn("font-display shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-white", ACTION_TONE[r.tone].button)}
            >
              {r.button}
            </button>
          ) : (
            <Link
              href={r.href}
              className={cn("font-display shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-white", ACTION_TONE[r.tone].button)}
            >
              {r.button}
            </Link>
          )}
        </li>
      ))}
      {rows.length > 15 && <li className="font-body pt-3 text-center text-xs text-stone-500">and {rows.length - 15} more</li>}
    </ul>
  );
}

function RecentTable({ rows }: { rows: DeliveryOrderRow[] }) {
  if (!rows.length) return <p className="font-body py-8 text-center text-sm text-stone-500">No deliveries yet.</p>;
  return (
    <div className="-mx-4 -my-4 overflow-x-auto">
      <table className="w-full min-w-[720px] text-left">
        <thead>
          <tr className="font-display border-b border-stone-100 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-500">
            <th className="px-4 py-2.5 font-bold">Order</th>
            <th className="px-3 py-2.5 font-bold">Business</th>
            <th className="px-3 py-2.5 font-bold">Route</th>
            <th className="px-3 py-2.5 font-bold">Rider</th>
            <th className="px-3 py-2.5 font-bold">Status</th>
            <th className="px-3 py-2.5 font-bold">Price</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody className="font-body divide-y divide-stone-100 text-sm text-stone-700">
          {rows.map((o) => (
            <tr key={o.id} className="hover:bg-stone-50">
              <td className="whitespace-nowrap px-4 py-3">
                <p className="font-display font-bold text-stone-900">{o.reference}</p>
                <p className="text-[11px] text-stone-500">
                  {formatPlatformWhen(o.createdAt)}
                  {o.source === "website" && <span className="ml-1.5 rounded bg-indigo-50 px-1 text-indigo-700">website</span>}
                </p>
              </td>
              <td className="max-w-[160px] truncate px-3 py-3">{o.businessName}</td>
              <td className="max-w-[200px] truncate px-3 py-3">
                {o.pickupArea} → {o.dropoffArea}
              </td>
              <td className="px-3 py-3">{o.riderName ?? <span className="text-amber-700">Not assigned</span>}</td>
              <td className="px-3 py-3">
                <span className={cn("font-display rounded-full px-2 py-0.5 text-[11px] font-bold", STATUS[o.status].badge)}>{STATUS[o.status].label}</span>
              </td>
              <td className="px-3 py-3">
                {o.price ? money(o.price) : "—"}
                {o.price ? (
                  <span className={cn("ml-1.5 text-[11px]", o.paymentStatus === "paid" ? "text-emerald-700" : "text-rose-600")}>
                    {o.paymentStatus === "paid" ? "paid" : "unpaid"}
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-3 text-right">
                <Link
                  href={`/platform/deliveries?order=${encodeURIComponent(o.id)}`}
                  className="font-display rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-white"
                >
                  Open
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
