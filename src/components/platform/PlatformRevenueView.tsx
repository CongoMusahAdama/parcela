"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Bike,
  CheckCircle2,
  CircleDollarSign,
  HandCoins,
  Loader2,
  MessageCircle,
  Percent,
  PiggyBank,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { buildSampleOrders, SAMPLE_COMMISSION } from "@/lib/delivery-samples";
import {
  fetchDeliverySettingsApi,
  listDeliveryOrdersApi,
  recordRiderPayoutApi,
  updateDeliverySettingsApi,
  type DeliveryOrderRow,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { showConfirmDialog, showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const PERIODS = [
  { id: "today", label: "Today", days: 0 },
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "all", label: "All time", days: null },
] as const;

const METHOD_LABEL = { momo: "MoMo", cash: "Cash", bank: "Bank", card: "Card" } as const;

const money = (n: number) => `GH₵\u00a0${Number.isInteger(n) ? n.toLocaleString("en-GH") : n.toFixed(2)}`;
const sum = (rows: DeliveryOrderRow[], pick: (r: DeliveryOrderRow) => number | null) =>
  Math.round(rows.reduce((total, r) => total + (pick(r) ?? 0), 0) * 100) / 100;

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233")) return digits;
  if (digits.startsWith("0")) return `233${digits.slice(1)}`;
  return digits;
}

type RiderGroup = {
  key: string;
  name: string;
  phone: string | null;
  orders: DeliveryOrderRow[];
  owedOrders: DeliveryOrderRow[];
  collected: number;
  earned: number;
  paidOut: number;
  owed: number;
};

/**
 * Money from deliveries. Customers and businesses pay Parcela; Parcela keeps
 * its percentage and pays each rider their share (marked here).
 */
export function PlatformRevenueView() {
  const [liveRows, setLiveRows] = useState<DeliveryOrderRow[]>([]);
  const [sampleRows, setSampleRows] = useState<DeliveryOrderRow[] | null>(null);
  const [liveCommission, setLiveCommission] = useState<number | null>(null);
  const [sampleCommission, setSampleCommission] = useState(SAMPLE_COMMISSION);
  const [commissionInput, setCommissionInput] = useState("");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("7d");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const sample = sampleRows !== null;
  const rows = sampleRows ?? liveRows;
  const commission = sample ? sampleCommission : (liveCommission ?? 20);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, settings] = await Promise.all([listDeliveryOrdersApi(), fetchDeliverySettingsApi()]);
      setLiveRows(list);
      setLiveCommission(settings.commissionPercent);
      setError(null);
      if (list.length === 0 && process.env.NODE_ENV === "development") {
        setSampleRows((prev) => prev ?? buildSampleOrders());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load revenue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setCommissionInput(String(commission));
  }, [commission]);

  const since = useMemo(() => {
    const p = PERIODS.find((x) => x.id === period)!;
    if (p.days === null) return null;
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - p.days);
    return d.getTime();
  }, [period]);
  const inPeriod = useCallback(
    (iso: string | null) => iso !== null && (since === null || new Date(iso).getTime() >= since),
    [since],
  );

  const paid = useMemo(() => rows.filter((r) => r.paymentStatus === "paid"), [rows]);
  const paidInPeriod = useMemo(() => paid.filter((r) => inPeriod(r.paidAt)), [paid, inPeriod]);
  const toCollect = useMemo(
    () => rows.filter((r) => r.paymentStatus !== "paid" && r.status !== "cancelled" && r.status !== "new"),
    [rows],
  );

  const stats = {
    collected: sum(paidInPeriod, (r) => r.price),
    parcela: sum(paidInPeriod, (r) => r.parcelaShare),
    paidOut: sum(paid.filter((r) => inPeriod(r.riderPaidAt)), (r) => r.riderShare),
    owed: sum(paid.filter((r) => !r.riderPaidAt), (r) => r.riderShare),
    toCollect: sum(toCollect, (r) => r.price ?? r.estimateHigh),
  };

  const riders = useMemo<RiderGroup[]>(() => {
    const map = new Map<string, RiderGroup>();
    for (const r of paid) {
      const key = r.riderPhone ? r.riderPhone.replace(/\D/g, "") : "none";
      const g =
        map.get(key) ??
        ({ key, name: r.riderName ?? "No rider assigned", phone: r.riderPhone, orders: [], owedOrders: [], collected: 0, earned: 0, paidOut: 0, owed: 0 } as RiderGroup);
      g.orders.push(r);
      g.collected += r.price ?? 0;
      g.earned += r.riderShare ?? 0;
      if (r.riderPaidAt) g.paidOut += r.riderShare ?? 0;
      else {
        g.owed += r.riderShare ?? 0;
        g.owedOrders.push(r);
      }
      map.set(key, g);
    }
    return [...map.values()].sort((a, b) => b.owed - a.owed);
  }, [paid]);

  async function saveCommission() {
    const value = Number(commissionInput);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      await showValidationAlert({ title: "Check the percentage", text: "Enter a number from 0 to 100." });
      return;
    }
    if (sample) {
      setSampleCommission(value);
      return;
    }
    setBusy("commission");
    try {
      const s = await updateDeliverySettingsApi(value);
      setLiveCommission(s.commissionPercent);
      await showSuccessAlert({
        title: "Saved",
        text: `Parcela keeps ${s.commissionPercent}% of each new delivery. Deliveries already paid or delivered keep their split.`,
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(null);
    }
  }

  async function payRider(g: RiderGroup) {
    if (g.owedOrders.length === 0) return;
    const ok = await showConfirmDialog({
      title: `Pay ${g.name} ${money(g.owed)}?`,
      text: `Marks ${g.owedOrders.length} deliver${g.owedOrders.length === 1 ? "y" : "ies"} as paid out. Send the money first (e.g. MoMo to ${g.phone ?? "the rider"}).`,
      confirmText: "Mark paid out",
      cancelText: "Cancel",
    });
    if (!ok) return;
    const ids = g.owedOrders.map((r) => r.id);
    if (sample) {
      const now = new Date().toISOString();
      setSampleRows((prev) => (prev ?? []).map((r) => (ids.includes(r.id) ? { ...r, riderPaidAt: now } : r)));
      return;
    }
    setBusy(g.key);
    try {
      await recordRiderPayoutApi(ids, true);
      await load();
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(null);
    }
  }

  const statCards = [
    { label: "Collected by Parcela", value: stats.collected, icon: Wallet, tone: "bg-[#133f3e] text-white", sub: "text-white/60", hint: "Paid by businesses and customers" },
    { label: `Parcela earnings (${commission}%)`, value: stats.parcela, icon: PiggyBank, tone: "bg-[#dcf3d9] text-[#133f3e]", sub: "text-[#1f7a6c]", hint: "Our share of what was collected" },
    { label: "Owed to riders", value: stats.owed, icon: HandCoins, tone: "bg-amber-50 text-amber-950 ring-1 ring-amber-200", sub: "text-amber-700", hint: "Not paid out yet (all time)" },
    { label: "Paid to riders", value: stats.paidOut, icon: Banknote, tone: "bg-white text-stone-900 ring-1 ring-stone-200", sub: "text-stone-500", hint: "Payouts in this period" },
  ];

  return (
    <main className="operator-portal-main space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">Money</p>
          <h1 className="font-display mt-1 hidden text-2xl font-bold tracking-tight text-stone-900 md:block">Revenue</h1>
          <p className="font-body mt-1.5 hidden max-w-2xl text-sm text-stone-600 md:block">
            Every delivery is paid to Parcela, never to the rider. Parcela keeps {commission}% and pays the
            rest to the rider who did the delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-stone-200 bg-white p-1">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={cn(
                  "font-display rounded-lg px-3 py-1.5 text-xs font-bold",
                  period === p.id ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-50",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-bold text-stone-700"
            aria-label="Refresh"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {sample && (
        <div className="flex flex-col gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="font-body flex-1 text-xs text-violet-900">
            <b className="font-semibold">Sample data.</b> Made-up payments to preview this page. Nothing is saved.
          </p>
          <button
            type="button"
            onClick={() => setSampleRows(null)}
            className="font-display shrink-0 rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-xs font-bold text-violet-900"
          >
            Hide samples
          </button>
        </div>
      )}

      {error && !sample ? (
        <p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : loading && !sample && rows.length === 0 ? (
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading revenue…
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map(({ label, value, icon: Icon, tone, sub, hint }) => (
              <div key={label} className={cn("rounded-2xl p-4 shadow-sm", tone)}>
                <p className={cn("font-body flex items-center gap-1.5 text-xs", sub)}>
                  <Icon className="size-3.5" /> {label}
                </p>
                <p className="font-display mt-1.5 text-2xl font-bold">{money(value)}</p>
                <p className={cn("font-body mt-0.5 text-[11px]", sub)}>{hint}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            {/* Rider payouts */}
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3.5">
                <h2 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
                  <Bike className="size-4 text-stone-400" /> Rider payouts
                </h2>
                <span className="font-body text-[11px] text-stone-500">From paid deliveries</span>
              </div>
              {riders.length === 0 ? (
                <p className="font-body px-4 py-10 text-center text-sm text-stone-500">
                  No paid deliveries yet. Record payments on the Deliveries page.
                </p>
              ) : (
                <>
                <ul className="divide-y divide-stone-100 md:hidden">
                  {riders.map((g) => (
                    <li key={g.key} className={cn("border-l-4 px-3.5 py-3", g.owed > 0 ? "border-l-amber-400" : "border-l-emerald-500")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display truncate text-sm font-bold text-stone-900">{g.name}</p>
                          <p className="font-body text-[11px] text-stone-500">
                            {g.orders.length} deliver{g.orders.length === 1 ? "y" : "ies"} · share {money(g.earned)} · paid {money(g.paidOut)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "font-display shrink-0 rounded-md px-2 py-0.5 text-xs font-bold",
                            g.owed > 0 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800",
                          )}
                        >
                          {g.owed > 0 ? `Owed ${money(g.owed)}` : "Settled"}
                        </span>
                      </div>
                      {(g.phone || (g.owed > 0 && g.key !== "none")) && (
                        <div className="mt-2.5 flex gap-2">
                          {g.phone && (
                            <a
                              href={`https://wa.me/${waNumber(g.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800"
                              aria-label={`WhatsApp ${g.name}`}
                            >
                              <MessageCircle className="size-4" />
                            </a>
                          )}
                          {g.owed > 0 && g.key !== "none" && (
                            <button
                              type="button"
                              disabled={busy === g.key}
                              onClick={() => void payRider(g)}
                              className="font-display inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-sm font-bold text-white disabled:opacity-60"
                            >
                              {busy === g.key ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                              Pay {money(g.owed)}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[640px] text-left">
                    <thead>
                      <tr className="bg-stone-50">
                        {["Rider", "Deliveries", "Collected", "Rider's share", "Paid out", "Owed", ""].map((h, i) => (
                          <th key={i} className="font-display px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500 first:pl-4">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {riders.map((g) => (
                        <tr key={g.key} className={cn("border-t border-stone-100 border-l-4", g.owed > 0 ? "border-l-amber-400" : "border-l-emerald-500")}>
                          <td className="px-3 py-3 pl-4">
                            <p className="font-display text-sm font-bold text-stone-900">{g.name}</p>
                            {g.phone && <p className="font-body text-[11px] text-stone-500">{g.phone}</p>}
                          </td>
                          <td className="font-body px-3 py-3 text-sm text-stone-700">{g.orders.length}</td>
                          <td className="font-body px-3 py-3 text-sm text-stone-700">{money(g.collected)}</td>
                          <td className="font-display px-3 py-3 text-sm font-bold text-stone-900">{money(g.earned)}</td>
                          <td className="font-body px-3 py-3 text-sm text-emerald-700">{money(g.paidOut)}</td>
                          <td className="px-3 py-3">
                            <span
                              className={cn(
                                "font-display inline-flex rounded-md px-2 py-0.5 text-xs font-bold",
                                g.owed > 0 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800",
                              )}
                            >
                              {g.owed > 0 ? money(g.owed) : "Settled"}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex justify-end gap-1.5">
                              {g.phone && (
                                <a
                                  href={`https://wa.me/${waNumber(g.phone)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-800"
                                  aria-label={`WhatsApp ${g.name}`}
                                >
                                  <MessageCircle className="size-3.5" />
                                </a>
                              )}
                              {g.owed > 0 && g.key !== "none" && (
                                <button
                                  type="button"
                                  disabled={busy === g.key}
                                  onClick={() => void payRider(g)}
                                  className="font-display inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                                >
                                  {busy === g.key ? <Loader2 className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />}
                                  Pay {money(g.owed)}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </section>

            <div className="space-y-4">
              {/* Commission */}
              <section className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
                <h2 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
                  <Percent className="size-4 text-stone-400" /> Parcela&apos;s share
                </h2>
                <p className="font-body mt-1 text-xs text-stone-500">
                  Taken from each delivery fee when it is paid or delivered. The rider gets the rest in their wallet. Changes apply to new deliveries only.
                </p>
                <div className="mt-3 flex gap-2">
                  <label className="relative flex-1">
                    <input
                      value={commissionInput}
                      onChange={(e) => setCommissionInput(e.target.value.replace(/[^0-9.]/g, ""))}
                      inputMode="decimal"
                      className="font-display w-full rounded-xl border border-stone-200 bg-stone-50 py-2.5 pl-3 pr-8 text-lg font-bold outline-none focus:border-stone-400 focus:bg-white"
                      aria-label="Parcela percentage"
                    />
                    <span className="font-display pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-stone-400">%</span>
                  </label>
                  <button
                    type="button"
                    disabled={busy === "commission" || Number(commissionInput) === commission}
                    onClick={() => void saveCommission()}
                    className="font-display min-h-11 rounded-xl bg-stone-900 px-5 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
                <p className="font-body mt-2.5 rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-stone-600">
                  Example: a GH₵ 30 delivery → Parcela {money(Math.round(30 * commission) / 100)}, rider{" "}
                  {money(30 - Math.round(30 * commission) / 100)}.
                </p>
              </section>

              {/* Still to collect */}
              <section className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4">
                <h2 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
                  <CircleDollarSign className="size-4 text-rose-500" /> Still to collect
                </h2>
                <p className="font-display mt-1 text-xl font-bold text-rose-800">{money(stats.toCollect)}</p>
                <p className="font-body text-[11px] text-stone-500">
                  {toCollect.length} confirmed or delivered order{toCollect.length === 1 ? "" : "s"} not paid yet
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {toCollect.slice(0, 5).map((r) => (
                    <li key={r.id} className="font-body flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs">
                      <span className="min-w-0 truncate">
                        <b className="font-display text-stone-900">{r.reference}</b> · {r.businessName}
                      </span>
                      <a
                        href={`https://wa.me/${waNumber(r.businessPhone)}?text=${encodeURIComponent(
                          `Hello ${r.businessName}, this is Parcela about delivery ${r.reference}. Please send payment of GH₵ ${r.price ?? r.estimateHigh ?? ""} to Parcela's MoMo. Thank you!`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-display shrink-0 rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200"
                      >
                        Remind
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Payments */}
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-3.5">
              <h2 className="font-display text-sm font-bold text-stone-900">Payments received</h2>
              <span className="font-body text-[11px] text-stone-500">
                {paidInPeriod.length} in {PERIODS.find((p) => p.id === period)!.label.toLowerCase()}
              </span>
            </div>
            {paidInPeriod.length === 0 ? (
              <p className="font-body px-4 py-10 text-center text-sm text-stone-500">No payments in this period.</p>
            ) : (
              <>
              <ul className="divide-y divide-stone-100 md:hidden">
                {paidInPeriod
                  .slice()
                  .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""))
                  .map((r) => (
                    <li key={r.id} className="px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-sm font-bold text-stone-900">{r.reference}</p>
                        <p className="font-display text-sm font-bold text-stone-900">{money(r.price ?? 0)}</p>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="font-body min-w-0 truncate text-xs text-stone-500">
                          {r.businessName} · {formatPlatformWhen(r.paidAt)}
                        </p>
                        <span className="font-display shrink-0 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-stone-700">
                          {r.paymentMethod ? METHOD_LABEL[r.paymentMethod] : "—"}
                        </span>
                      </div>
                      <div className="font-body mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="text-stone-500">
                          Parcela <b className="font-display text-[#1f7a6c]">{money(r.parcelaShare ?? 0)}</b>
                        </span>
                        <span className="text-stone-500">
                          {r.riderName ? r.riderName.split(" ")[0] : "Rider"} <b className="font-display text-stone-800">{money(r.riderShare ?? 0)}</b>
                        </span>
                        <span
                          className={cn(
                            "font-display rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase",
                            r.riderPaidAt ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900",
                          )}
                        >
                          {r.riderPaidAt ? "Paid out" : "Owed"}
                        </span>
                      </div>
                    </li>
                  ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] text-left">
                  <thead>
                    <tr className="bg-stone-50">
                      {["Paid", "Order", "Business", "Method", "Price", "Parcela", "Rider", "Rider payout"].map((h) => (
                        <th key={h} className="font-display px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500 first:pl-4">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {paidInPeriod
                      .slice()
                      .sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? ""))
                      .map((r) => (
                        <tr key={r.id} className="border-t border-stone-100">
                          <td className="font-body px-3 py-2.5 pl-4 text-xs text-stone-500">{formatPlatformWhen(r.paidAt)}</td>
                          <td className="font-display px-3 py-2.5 text-sm font-bold text-stone-900">{r.reference}</td>
                          <td className="font-body max-w-[180px] truncate px-3 py-2.5 text-sm text-stone-700">{r.businessName}</td>
                          <td className="px-3 py-2.5">
                            <span className="font-display rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold uppercase text-stone-700">
                              {r.paymentMethod ? METHOD_LABEL[r.paymentMethod] : "—"}
                            </span>
                          </td>
                          <td className="font-display px-3 py-2.5 text-sm font-bold text-stone-900">{money(r.price ?? 0)}</td>
                          <td className="font-display px-3 py-2.5 text-sm font-bold text-[#1f7a6c]">{money(r.parcelaShare ?? 0)}</td>
                          <td className="font-body px-3 py-2.5 text-sm text-stone-700">
                            {money(r.riderShare ?? 0)}
                            {r.riderName ? <span className="text-[11px] text-stone-400"> · {r.riderName.split(" ")[0]}</span> : null}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={cn(
                                "font-display rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
                                r.riderPaidAt ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900",
                              )}
                            >
                              {r.riderPaidAt ? "Paid out" : "Owed"}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>
        </>
      )}
    </main>
  );
}
