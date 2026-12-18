"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, MessageSquareText, PauseCircle, RefreshCw, Search } from "lucide-react";
import { smsLogApi, type SmsLogRow, type SmsLogView } from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { cn } from "@/lib/utils";

type Filter = "all" | "sent" | "failed";

const STATUS: Record<SmsLogRow["status"], { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  sent: { label: "Sent", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", Icon: CheckCircle2 },
  failed: { label: "Not sent", cls: "bg-rose-50 text-rose-700 ring-rose-200", Icon: AlertTriangle },
  off: { label: "SMS off", cls: "bg-stone-100 text-stone-600 ring-stone-200", Icon: PauseCircle },
};

/** 233241234567 -> 024 123 4567 */
function showPhone(p: string) {
  const local = p.replace(/\D/g, "").replace(/^233/, "0");
  return local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : p;
}

const isToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

/** Delivery overview: every SMS Parcela sent, with what failed and why. */
export function PlatformDeliveryOverviewView() {
  const [data, setData] = useState<SmsLogView | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await smsLogApi());
      setProblem("");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't load the SMS log.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const messages = useMemo(() => data?.messages ?? [], [data]);
  const today = messages.filter((m) => isToday(m.at));
  const sentToday = today.filter((m) => m.status === "sent").length;
  const failedToday = today.filter((m) => m.status === "failed").length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "").replace(/^0/, "");
    return messages.filter(
      (m) =>
        (filter === "all" || m.status === filter) &&
        (!q || m.message.toLowerCase().includes(q) || (m.reference ?? "").toLowerCase().includes(q) || (digits.length >= 3 && m.to.includes(digits))),
    );
  }, [messages, filter, query]);

  const stats = [
    { label: "SMS credits left", value: data?.credits ?? "—", tone: "text-stone-900" },
    { label: "Sent today", value: sentToday, tone: "text-emerald-700" },
    { label: "Not sent today", value: failedToday, tone: failedToday ? "text-rose-700" : "text-stone-900" },
    { label: "All texts", value: messages.length, tone: "text-stone-900" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-stone-900 sm:text-2xl">Delivery overview</h1>
          <p className="font-body mt-1 text-sm text-stone-600">Every SMS Parcela sends to customers, businesses and riders. Codes and passwords are hidden.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700"
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Refresh
        </button>
      </div>

      {data && !data.enabled && (
        <p className="font-body rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          SMS is switched off, so texts are only written here and not sent.
        </p>
      )}
      {problem && <p className="font-body rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{problem}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-stone-200 bg-white p-4">
            <p className="font-body text-xs text-stone-500">{s.label}</p>
            <p className={cn("font-display mt-1 text-2xl font-bold", s.tone)}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <MessageSquareText className="size-5 text-emerald-700" />
            <h2 className="font-display text-base font-bold text-stone-900">SMS sent</h2>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex rounded-xl bg-stone-100 p-1">
              {(["all", "sent", "failed"] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn(
                    "font-display flex-1 rounded-lg px-3 py-1.5 text-xs font-bold",
                    filter === f ? "bg-white text-stone-900 shadow-sm" : "text-stone-500",
                  )}
                >
                  {f === "all" ? "All" : f === "sent" ? "Sent" : "Not sent"}
                </button>
              ))}
            </div>
            <label className="flex h-10 items-center gap-2 rounded-xl border border-stone-200 px-3">
              <Search className="size-4 text-stone-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Phone, order or word"
                className="font-body w-full min-w-0 bg-transparent text-base outline-none sm:w-48 sm:text-sm"
              />
            </label>
          </div>
        </div>

        {data === null && !problem ? (
          <div className="flex justify-center p-10">
            <Loader2 className="size-6 animate-spin text-stone-400" />
          </div>
        ) : shown.length === 0 ? (
          <p className="font-body p-8 text-center text-sm text-stone-500">
            {messages.length ? "No texts match." : "No SMS yet. Texts appear here as soon as Parcela sends them."}
          </p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {shown.map((m) => {
              const st = STATUS[m.status];
              return (
                <li key={m.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-display text-sm font-bold text-stone-900">{showPhone(m.to)}</span>
                    <span className={cn("font-display inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1", st.cls)}>
                      <st.Icon className="size-3" /> {st.label}
                    </span>
                    {m.reference && <span className="font-body rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">{m.reference}</span>}
                    <span className="font-body ml-auto text-xs text-stone-500">{formatPlatformWhen(m.at)}</span>
                  </div>
                  <p className="font-body mt-1.5 whitespace-pre-line break-words text-sm text-stone-700">{m.message}</p>
                  {m.error && <p className="font-body mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">Why: {m.error}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
