"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Banknote, Loader2, RefreshCw, Wallet } from "lucide-react";
import { riderApi, type RiderMe, type RiderWallet, type WalletEntry } from "@/lib/rider-api";
import { cn } from "@/lib/utils";

const money = (n: number) => `${n < 0 ? "−" : ""}GHS ${Math.abs(n).toFixed(2)}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GH", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const LABEL: Record<WalletEntry["type"], string> = {
  earning: "Delivery earnings",
  cash_held: "Cash you collected",
  cash_handin: "Cash handed in",
  withdrawal: "Withdrawal to MoMo",
  adjustment: "Correction by Parcela",
};

/** The rider's wallet: balance, cash owed, withdraw to MoMo, hand in cash, history. */
export function LiveWallet({ me, onBack }: { me: RiderMe; onBack: () => void }) {
  const [w, setW] = useState<RiderWallet | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  const load = useCallback(async () => {
    try {
      setW(await riderApi.wallet());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your wallet.");
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function withdraw() {
    const value = Number(amount);
    if (!value) return;
    setBusy(true);
    setError("");
    try {
      setW(await riderApi.withdraw(value));
      setWithdrawing(false);
      setAmount("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't withdraw.");
    } finally {
      setBusy(false);
    }
  }

  async function handIn() {
    setBusy(true);
    setError("");
    try {
      const link = await riderApi.handIn();
      window.location.href = link.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open the payment.");
      setBusy(false);
    }
  }

  const owes = (w?.cashOwed ?? 0) > 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-[max(0.9rem,env(safe-area-inset-top))]">
        <header className="relative flex h-11 items-center justify-center">
          <button type="button" onClick={onBack} aria-label="Back" className="absolute left-0 flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <ArrowLeft className="size-[18px]" />
          </button>
          <h1 className="text-[17px] font-semibold">Wallet</h1>
          <button type="button" onClick={load} aria-label="Refresh" className="absolute right-0 flex size-10 items-center justify-center rounded-full bg-r-card ring-1 ring-white/[0.07]">
            <RefreshCw className="size-[18px]" />
          </button>
        </header>

        {!w ? (
          <div className="mt-16 flex justify-center">{error ? <p className="text-rose-300">{error}</p> : <Loader2 className="size-7 animate-spin text-leaf" />}</div>
        ) : (
          <>
            <div className={cn("mt-5 rounded-[26px] p-5", owes ? "bg-rose-500/90 text-white" : "bg-leaf text-r-onleaf")}>
              <p className="flex items-center gap-2 text-[14px] opacity-80">
                <Wallet className="size-4" /> {owes ? "You owe Parcela" : "Available to withdraw"}
              </p>
              <p className="mt-1 text-[2.3rem] font-semibold leading-none">{owes ? money(w.cashOwed) : money(w.balance)}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                <span>
                  <span className="block opacity-70">Earned this week</span>
                  <b className="text-[15px]">{money(w.earnedThisWeek)}</b>
                </span>
                <span>
                  <span className="block opacity-70">Paid to</span>
                  <b className="text-[15px]">{me.momoNumber ? `${me.momoNetwork} ${me.momoNumber}` : "No MoMo yet"}</b>
                </span>
              </div>
            </div>

            {owes ? (
              <div className="mt-3 rounded-[22px] bg-r-card p-4 ring-1 ring-white/[0.06]">
                <p className="text-[14px] text-r-fg/70">
                  Hand in {money(w.cashOwed)} within 24 hours to keep getting orders. Pay it by MoMo, or bring it to the Parcela office.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handIn}
                  className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-50"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Banknote className="size-4" />} Hand in by MoMo
                </button>
              </div>
            ) : withdrawing ? (
              <div className="mt-3 rounded-[22px] bg-r-card p-4 ring-1 ring-white/[0.06]">
                <p className="text-[14px] font-semibold">How much? (GHS {w.minWithdrawal} or more)</p>
                <div className="mt-2 flex gap-2">
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    placeholder="0.00"
                    className="h-12 min-w-0 flex-1 rounded-xl bg-r-card2 px-4 text-[18px] outline-none ring-1 ring-white/10 focus:ring-leaf"
                  />
                  <button type="button" onClick={() => setAmount(String(Math.floor(w.balance * 100) / 100))} className="h-12 rounded-xl px-3 text-[14px] font-semibold text-leaf ring-1 ring-leaf/40">
                    All
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setWithdrawing(false)} className="h-12 rounded-full text-[15px] font-semibold ring-1 ring-white/15">
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy || Number(amount) < w.minWithdrawal}
                    onClick={withdraw}
                    className="flex h-12 items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-40"
                  >
                    {busy && <Loader2 className="size-4 animate-spin" />} Send to MoMo
                  </button>
                </div>
                <p className="mt-2 text-[12px] text-r-fg/45">Free. {w.payoutsAutomatic ? "Usually arrives in minutes." : "Parcela sends it to your MoMo, usually the same day."}</p>
              </div>
            ) : (
              <button
                type="button"
                disabled={!w.canWithdraw || w.pendingWithdrawals > 0}
                onClick={() => setWithdrawing(true)}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-r-card text-[15px] font-semibold ring-1 ring-white/10 disabled:opacity-45"
              >
                <ArrowUpRight className="size-4" />
                {w.pendingWithdrawals > 0
                  ? `Sending ${money(w.pendingWithdrawals)} to your MoMo…`
                  : w.canWithdraw
                    ? "Withdraw to MoMo"
                    : `Withdraw from GHS ${w.minWithdrawal}`}
              </button>
            )}

            {error && <p className="mt-3 text-[14px] text-rose-300">{error}</p>}

            <h2 className="mt-7 px-1 text-[13px] font-medium text-r-fg/45">History</h2>
            {w.entries.length === 0 ? (
              <p className="mt-2 rounded-[22px] bg-r-card p-5 text-center text-[14px] text-r-fg/55 ring-1 ring-white/[0.06]">
                Nothing yet. Your 90% of each delivery shows here.
              </p>
            ) : (
              <ul className="mt-2 overflow-hidden rounded-[22px] bg-r-card ring-1 ring-white/[0.06]">
                {w.entries.map((e, i) => (
                  <li key={e.id} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-white/[0.05]")}>
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", e.amount >= 0 ? "bg-leaf/15 text-leaf" : "bg-white/[0.06] text-r-fg/70")}>
                      {e.amount >= 0 ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{LABEL[e.type]}</span>
                      <span className="block truncate text-[12px] text-r-fg/45">
                        {[e.reference, e.note, when(e.at)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className={cn("block text-[15px] font-semibold", e.status === "failed" ? "text-r-fg/35 line-through" : e.amount >= 0 ? "text-leaf" : "")}>
                        {e.amount >= 0 ? "+" : ""}
                        {money(e.amount)}
                      </span>
                      {e.status !== "done" && (
                        <span className={cn("text-[11px]", e.status === "pending" ? "text-amber-300" : "text-rose-300")}>{e.status === "pending" ? "Sending" : "Failed"}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
