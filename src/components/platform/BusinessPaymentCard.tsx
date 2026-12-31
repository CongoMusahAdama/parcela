"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, Loader2, Send, Wallet } from "lucide-react";
import {
  businessPayoutOrdersApi,
  businessPayoutsApi,
  ghanaBanksApi,
  markBusinessPaidApi,
  payBusinessApi,
  type BusinessInput,
  type BusinessPayoutOrder,
  type BusinessPayoutSummary,
  type DeliveryBusinessRow,
  type PaymentMode,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { showConfirmDialog, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

export type PaymentSetup = Pick<
  BusinessInput,
  "paymentMode" | "payoutMethod" | "payoutNetwork" | "payoutBankName" | "payoutNumber" | "payoutName"
>;

const MOMO_NETWORKS = ["MTN", "Telecel", "AT"];
const money = (n: number) => `GHS ${n.toFixed(2)}`;

const MODES: { id: PaymentMode; title: string; text: string }[] = [
  {
    id: "fee-only",
    title: "Delivery fee only",
    text: "The customer pays the business for the goods. Parcela collects only the delivery fee.",
  },
  {
    id: "one-payment",
    title: "One payment",
    text: "The customer pays goods + delivery once. Paystack splits online payments: goods to the business (less Paystack's 1.95% fee), delivery fee to Parcela.",
  },
  {
    id: "business-collects",
    title: "Business collects all",
    text: "The customer pays the business for goods + delivery. The business sends Parcela the delivery fee by MoMo. Riders collect nothing and are called only when the order is packed.",
  },
];

/** Ghana banks from Paystack, loaded once. Empty until Paystack is set up. */
function useBanks() {
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  useEffect(() => {
    void ghanaBanksApi().then(setBanks, () => setBanks([]));
  }, []);
  return banks;
}

/** "How customers pay" and, for one payment, where the goods money goes. */
export function PaymentSetupFields({
  value,
  onChange,
  fieldClass,
  labelClass,
}: {
  value: PaymentSetup;
  onChange: (patch: PaymentSetup) => void;
  fieldClass: string;
  labelClass: string;
}) {
  const banks = useBanks();
  const mode = value.paymentMode ?? "fee-only";
  const method = value.payoutMethod ?? "momo";
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {MODES.map((m) => {
          const on = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange({ paymentMode: m.id, ...(m.id === "one-payment" && !value.payoutMethod ? { payoutMethod: "momo" } : {}) })}
              className={cn(
                "rounded-xl border p-3 text-left transition-colors",
                on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white hover:border-stone-300",
              )}
            >
              <span className="font-display block text-sm font-bold">{m.title}</span>
              <span className={cn("font-body mt-1 block text-[11px] leading-snug", on ? "text-white/70" : "text-stone-500")}>{m.text}</span>
            </button>
          );
        })}
      </div>

      {mode === "one-payment" && (
        <div className="rounded-xl bg-stone-50 p-3">
          <p className="font-display text-[11px] font-bold uppercase tracking-wide text-stone-500">Where we send their goods money</p>
          <div className="mt-2 flex gap-1.5">
            {(["momo", "bank"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ payoutMethod: m, payoutNetwork: "", payoutBankName: "" })}
                className={cn(
                  "font-display rounded-lg px-3 py-1.5 text-xs font-bold",
                  method === m ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200",
                )}
              >
                {m === "momo" ? "Mobile money" : "Bank account"}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label>
              <span className={labelClass}>{method === "momo" ? "Network" : "Bank"}</span>
              {method === "momo" ? (
                <select className={fieldClass} value={value.payoutNetwork ?? ""} onChange={(e) => onChange({ payoutNetwork: e.target.value })}>
                  <option value="">Choose</option>
                  {MOMO_NETWORKS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              ) : banks.length ? (
                <select
                  className={fieldClass}
                  value={value.payoutNetwork ?? ""}
                  onChange={(e) =>
                    onChange({ payoutNetwork: e.target.value, payoutBankName: banks.find((b) => b.code === e.target.value)?.name ?? "" })
                  }
                >
                  <option value="">Choose the bank</option>
                  {banks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={fieldClass}
                  value={value.payoutBankName ?? ""}
                  onChange={(e) => onChange({ payoutBankName: e.target.value, payoutNetwork: e.target.value })}
                  placeholder="Bank name"
                />
              )}
            </label>
            <label>
              <span className={labelClass}>{method === "momo" ? "MoMo number" : "Account number"}</span>
              <input
                className={fieldClass}
                value={value.payoutNumber ?? ""}
                onChange={(e) => onChange({ payoutNumber: e.target.value })}
                inputMode="numeric"
                placeholder={method === "momo" ? "024 123 4567" : "Account number"}
              />
            </label>
            <label>
              <span className={labelClass}>Name on the account</span>
              <input className={fieldClass} value={value.payoutName ?? ""} onChange={(e) => onChange({ payoutName: e.target.value })} />
            </label>
          </div>
          {method === "bank" && !banks.length && (
            <p className="font-body mt-2 text-[11px] text-amber-700">
              The bank list appears once Paystack is set up. Until then, payouts to banks are sent by hand.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const pickSetup = (b: DeliveryBusinessRow): PaymentSetup => ({
  paymentMode: b.paymentMode ?? "fee-only",
  payoutMethod: b.payoutMethod ?? undefined,
  payoutNetwork: b.payoutNetwork ?? "",
  payoutBankName: b.payoutBankName ?? "",
  payoutNumber: b.payoutNumber ?? "",
  payoutName: b.payoutName ?? "",
});

/** Problem with the payout details, or null when they're complete. */
export function payoutProblem(v: PaymentSetup) {
  if (v.paymentMode !== "one-payment") return null;
  if (!v.payoutNetwork?.trim()) return v.payoutMethod === "bank" ? "Choose the bank." : "Choose the MoMo network.";
  if (!/^[0-9 ]{6,20}$/.test(v.payoutNumber?.trim() ?? "")) return "Enter the account or MoMo number.";
  if ((v.payoutName?.trim().length ?? 0) < 2) return "Enter the name on the account.";
  return null;
}

/** On a business's details: how its customers pay, and the goods money Parcela owes it. */
export function BusinessPaymentCard({
  business,
  sample,
  saving,
  onSave,
}: {
  business: DeliveryBusinessRow;
  sample: boolean;
  saving: boolean;
  onSave: (patch: PaymentSetup) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PaymentSetup>(() => pickSetup(business));
  const [summary, setSummary] = useState<BusinessPayoutSummary | null>(null);
  const [orders, setOrders] = useState<BusinessPayoutOrder[]>([]);
  const [busy, setBusy] = useState<"" | "pay" | "manual">("");
  const one = (business.paymentMode ?? "fee-only") === "one-payment";
  const collectsAll = business.paymentMode === "business-collects";

  const load = useCallback(async () => {
    if (sample) return;
    try {
      const [all, list] = await Promise.all([businessPayoutsApi(), businessPayoutOrdersApi(business.id)]);
      setSummary(all.find((s) => s.businessId === business.id) ?? null);
      setOrders(list);
    } catch {
      // Shown as empty; the rest of the page still works.
    }
  }, [business.id, sample]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    const problem = payoutProblem(draft);
    if (problem) return showValidationAlert({ title: "Check the payout details", text: problem });
    onSave(draft);
    setEditing(false);
  }

  async function pay(manual: boolean) {
    if (!summary?.owed) return;
    const ok = await showConfirmDialog({
      title: manual ? "Mark as paid by hand?" : `Send ${money(summary.owed)} now?`,
      text: manual
        ? `Only do this after you sent ${money(summary.owed)} to ${business.name} yourself.`
        : `Paystack sends ${money(summary.owed)} to ${business.payoutName ?? business.name} (${business.payoutMethod === "bank" ? business.payoutBankName : business.payoutNetwork} ${business.payoutNumber}).`,
      confirmText: manual ? "Mark paid" : "Send now",
      cancelText: "Cancel",
    });
    if (!ok) return;
    setBusy(manual ? "manual" : "pay");
    try {
      if (manual) await markBusinessPaidApi(business.id);
      else {
        const r = await payBusinessApi(business.id);
        await showValidationAlert({ title: r.sent ? "Payout sent" : "Nothing sent", text: r.message });
      }
      await load();
    } catch (err) {
      await showValidationAlert({ title: "Payout not sent", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy("");
    }
  }

  const field =
    "font-body w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-900 outline-none focus:border-stone-400";
  const label = "font-display mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500";

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-stone-900">
          <Wallet className="size-4 text-[#1f7a6c]" /> How customers pay
        </h3>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(pickSetup(business));
              setEditing(true);
            }}
            className="font-display rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
          >
            Edit payment details
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-3">
          <PaymentSetupFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} fieldClass={field} labelClass={label} />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="font-display rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-bold text-stone-600">
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="font-display rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2">
          <p className="font-display text-sm font-bold text-stone-800">{one ? "One payment (goods + delivery)" : collectsAll ? "Business collects all" : "Delivery fee only"}</p>
          {one ? (
            business.payoutNumber ? (
              <p className="font-body mt-0.5 text-xs text-stone-500">
                Goods money goes to {business.payoutName} ·{" "}
                {business.payoutMethod === "bank" ? business.payoutBankName : `${business.payoutNetwork} MoMo`} {business.payoutNumber}
              </p>
            ) : (
              <p className="font-body mt-0.5 text-xs font-semibold text-amber-700">Add their MoMo or bank details so we can pay them.</p>
            )
          ) : (
            <p className="font-body mt-0.5 text-xs text-stone-500">
              {collectsAll
                ? "The customer pays the business for goods + delivery. The business sends Parcela the delivery fee by MoMo; record it on each order. Riders collect nothing and are called when the order is packed."
                : "The business collects the goods money itself."}
            </p>
          )}
        </div>
      )}

      {!editing && (one || (summary && (summary.owed || summary.paidTotal))) && summary && (
        <div className="mt-3 border-t border-stone-100 pt-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Owed now", summary.owed, "text-[#1f7a6c]"],
              ["Customer to pay", summary.waiting, "text-stone-700"],
              ["Paid so far", summary.paidTotal, "text-stone-500"],
            ].map(([t, v, tone]) => (
              <div key={t as string} className="rounded-lg bg-stone-50 px-2 py-2">
                <p className={cn("font-display text-sm font-bold", tone as string)}>{money(v as number)}</p>
                <p className="font-body text-[10px] text-stone-500">{t as string}</p>
              </div>
            ))}
          </div>
          {summary.pending > 0 && <p className="font-body mt-2 text-[11px] text-sky-700">{money(summary.pending)} on its way by Paystack.</p>}
          <p className="font-body mt-2 text-[11px] text-stone-500">
            Online payments are split by Paystack, so the business gets its goods money on Paystack&apos;s schedule (usually the next working day). If you agreed to cash for an order, Parcela sends the money once the rider records it. Anything that fails is tried again at 5pm.
            {summary.lastPaidAt ? ` Last paid ${formatPlatformWhen(summary.lastPaidAt)}.` : ""}
          </p>
          {summary.owed > 0 && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={Boolean(busy) || !summary.payoutReady}
                onClick={() => void pay(false)}
                className="font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1f7a6c] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy === "pay" ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Pay now
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void pay(true)}
                className="font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-200 px-3 py-2 text-xs font-bold text-stone-700 disabled:opacity-50"
              >
                {busy === "manual" ? <Loader2 className="size-3.5 animate-spin" /> : <Banknote className="size-3.5" />} Mark paid by hand
              </button>
            </div>
          )}
          {orders.length > 0 && (
            <ul className="mt-3 max-h-48 space-y-1 overflow-y-auto">
              {orders.map((o) => (
                <li key={o.id} className="font-body flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-stone-50">
                  <span className="min-w-0 truncate text-stone-700">
                    <b className="font-display">{o.reference}</b> · {o.customerName}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-semibold text-stone-800">{money(o.goodsAmount)}</span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase",
                        o.payout === "paid" && "bg-emerald-50 text-emerald-800",
                        o.payout === "owed" && "bg-amber-50 text-amber-800",
                        o.payout === "pending" && "bg-sky-50 text-sky-800",
                        o.payout === "not-yet" && "bg-stone-100 text-stone-500",
                      )}
                    >
                      {o.payout === "paid" ? (
                        <>
                          <CheckCircle2 className="mr-0.5 inline size-2.5" />
                          paid
                        </>
                      ) : o.payout === "owed" ? (
                        "owed"
                      ) : o.payout === "pending" ? (
                        "sending"
                      ) : (
                        "not paid yet"
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
