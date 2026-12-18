"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  recordOfficeHandInApi,
  riderWalletApi,
  settleWithdrawalApi,
  type RiderWalletEntryRow,
  type RiderWalletView,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { showConfirmDialog, showNotePrompt, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const money = (n: number) => `${n < 0 ? "−" : ""}GH₵ ${Math.abs(n).toFixed(2)}`;
const LABEL: Record<RiderWalletEntryRow["type"], string> = {
  earning: "Delivery (90%)",
  cash_held: "Cash collected",
  cash_handin: "Cash handed in",
  withdrawal: "Withdrawal",
  adjustment: "Correction",
};

/** A rider's wallet on their profile: balance, cash owed, withdrawals to pay, hand-ins. */
export function RiderWalletPanel({ riderId, momo }: { riderId: string; momo: string | null }) {
  const [w, setW] = useState<RiderWalletView | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    riderWalletApi(riderId)
      .then((v) => {
        setW(v);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [riderId]);
  useEffect(load, [load]);

  async function act(fn: () => Promise<RiderWalletView>) {
    setBusy(true);
    try {
      setW(await fn());
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function handIn() {
    const text = await showNotePrompt({
      title: "Cash handed in at the office",
      text: `How much did they hand in? (GH₵)${w && w.cashOwed > 0 ? ` They owe ${money(w.cashOwed)}.` : ""}`,
      placeholder: w && w.cashOwed > 0 ? String(w.cashOwed) : "0",
      confirmText: "Record",
    });
    if (text === null) return;
    const amount = Number(String(text).replace(/[^\d.]/g, ""));
    if (!amount) return;
    await act(() => recordOfficeHandInApi(riderId, amount));
  }

  async function settle(e: RiderWalletEntryRow, result: "done" | "failed") {
    const ok = await showConfirmDialog({
      title: result === "done" ? `Mark ${money(-e.amount)} as sent?` : "Mark this withdrawal as failed?",
      text: result === "done" ? `Only after you sent it to ${momo ?? "their MoMo"}.` : "The money goes back into their wallet.",
      confirmText: result === "done" ? "Yes, I sent it" : "Mark failed",
    });
    if (ok) await act(() => settleWithdrawalApi(e.id, result));
  }

  if (failed) return <p className="font-body text-xs text-rose-700">Could not load the wallet.</p>;
  if (!w)
    return (
      <p className="font-body flex items-center gap-2 text-xs text-stone-500">
        <Loader2 className="size-3.5 animate-spin" /> Loading wallet…
      </p>
    );

  const waiting = w.entries.filter((e) => e.type === "withdrawal" && e.status === "pending");
  return (
    <section className="space-y-2">
      <p className="font-display text-[11px] font-bold uppercase tracking-wide text-stone-500">Wallet</p>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Balance", money(w.balance), w.balance < 0 ? "text-rose-700" : "text-stone-900"],
          ["Owes Parcela", money(w.cashOwed), w.cashOwed > 0 ? "text-rose-700" : "text-stone-900"],
          ["Earned this week", money(w.earnedThisWeek), "text-emerald-800"],
        ].map(([k, v, tone]) => (
          <div key={k} className="rounded-xl border border-stone-200 bg-white px-3 py-2">
            <p className="font-body text-[10px] text-stone-500">{k}</p>
            <p className={cn("font-display text-sm font-bold", tone)}>{v}</p>
          </div>
        ))}
      </div>
      {w.overCashLimit && (
        <p className="font-body rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 ring-1 ring-rose-200">
          Over the GH₵ 500 cash limit. Don&apos;t give them cash orders until they hand in.
        </p>
      )}
      {waiting.map((e) => (
        <div key={e.id} className="font-body flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          <span>
            <b className="font-display">Withdrawal waiting: {money(-e.amount)}</b> to {momo ?? "their MoMo"} ({formatPlatformWhen(e.at)})
            {w.payoutsAutomatic ? " · Paystack is sending it" : " · send it by MoMo, then mark it sent"}
          </span>
          {!w.payoutsAutomatic && (
            <span className="flex gap-1.5">
              <button type="button" disabled={busy} onClick={() => void settle(e, "failed")} className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 font-semibold text-stone-700">
                Failed
              </button>
              <button type="button" disabled={busy} onClick={() => void settle(e, "done")} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white">
                Mark sent
              </button>
            </span>
          )}
        </div>
      ))}
      <div className="flex justify-end">
        <button type="button" disabled={busy} onClick={() => void handIn()} className="font-display rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-700 hover:border-stone-300">
          Record cash handed in
        </button>
      </div>
      {w.entries.length > 0 && (
        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
          {w.entries.slice(0, 12).map((e) => (
            <li key={e.id} className="font-body flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
              <span className="min-w-0 truncate text-stone-600">
                {LABEL[e.type]} {e.reference ? `· ${e.reference}` : ""} · {formatPlatformWhen(e.at)}
                {e.status !== "done" && <b className={e.status === "pending" ? " text-amber-700" : " text-rose-700"}> · {e.status}</b>}
              </span>
              <span className={cn("font-display shrink-0 font-bold", e.status === "failed" ? "text-stone-300 line-through" : e.amount >= 0 ? "text-emerald-700" : "text-stone-800")}>
                {e.amount >= 0 ? "+" : ""}
                {money(e.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
