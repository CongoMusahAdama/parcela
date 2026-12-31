"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellRing,
  Bike,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Eye,
  Hourglass,
  KeyRound,
  Link2,
  Loader2,
  MessageCircle,
  Package,
  Phone,
  PlusCircle,
  RefreshCw,
  Send,
  Smartphone,
  Search,
  Tag,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { LabelMakerModal } from "@/components/platform/DeliveryLabel";
import { TeamOrderModal } from "@/components/platform/TeamOrderModal";
import { PlatformTablePagination } from "@/components/platform/PlatformTablePagination";
import { ApiError } from "@/lib/api-client";
import {
  assignDeliveryRiderApi,
  fetchDeliverySettingsApi,
  listDeliveryOrdersApi,
  listOrdersWithBusinessApi,
  recordDeliveryPaymentApi,
  setOrderGoodsApi,
  setDeliveryPayChoiceApi,
  confirmDeliveryApi,
  setDeliveryPriceApi,
  sendDeliveryPayLinkApi,
  markDeliveryPackedApi,
  markDeliveryArrivedApi,
  deleteDeliveryOrderApi,
  sendTestDeliveryPushApi,
  updateDeliveryStatusApi,
  listRidersApi,
  type DeliveryRiderRow,
  type DeliveryOrderRow,
  type DeliveryStatus,
  type PaymentMethod,
} from "@/lib/platform-api";
import { buildSampleOrders, buildSampleRiders, SAMPLE_COMMISSION } from "@/lib/delivery-samples";

const SAMPLE_RIDERS = buildSampleRiders();

/** Where an order came from (orders booked on /book get no tag). */
const SOURCE_TAG: Record<string, { label: string; title: string; tone: string } | undefined> = {
  book: { label: "Website booking", title: "Booked on useparcela.com (also sent to WhatsApp)", tone: "bg-teal-50 text-teal-800 ring-teal-200" },
  website: { label: "Shop website", title: "Sent automatically by the business's website", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  shopify: { label: "Shopify", title: "Sent automatically by their Shopify store", tone: "bg-lime-50 text-lime-800 ring-lime-200" },
  woocommerce: { label: "WooCommerce", title: "Sent automatically by their WooCommerce store", tone: "bg-violet-50 text-violet-800 ring-violet-200" },
  link: { label: "Shop link", title: "The customer booked on the shop's Parcela link", tone: "bg-pink-50 text-pink-800 ring-pink-200" },
  whatsapp: { label: "WhatsApp", title: "Entered by the team from WhatsApp", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  sms: { label: "SMS alert", title: "Entered by the team from an SMS alert", tone: "bg-amber-50 text-amber-900 ring-amber-200" },
  phone: { label: "Phone call", title: "Entered by the team from a call", tone: "bg-stone-100 text-stone-700 ring-stone-200" },
  "walk-in": { label: "Walk-in", title: "Entered by the team", tone: "bg-stone-100 text-stone-700 ring-stone-200" },
};
import { formatPlatformWhen, formatPlatformWhenRelative } from "@/lib/platform-demo";
import {
  disablePush,
  enablePush,
  getPushState,
  isIos,
  isStandaloneApp,
  registerPlatformServiceWorker,
  setAppBadge,
  type PushState,
  OPEN_ORDER_EVENT,
} from "@/lib/platform-push";
import { showConfirmDialog, showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { usePlatformPagination } from "@/lib/platform-pagination";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  DeliveryStatus,
  { label: string; badge: string; rowTone: string; next?: DeliveryStatus; nextLabel?: string }
> = {
  new: { label: "New", badge: "bg-amber-100 text-amber-900", rowTone: "border-l-amber-400", next: "confirmed", nextLabel: "Confirm" },
  confirmed: { label: "Confirmed", badge: "bg-sky-100 text-sky-900", rowTone: "border-l-sky-400", next: "picked_up", nextLabel: "Picked up" },
  picked_up: { label: "On the way", badge: "bg-violet-100 text-violet-900", rowTone: "border-l-violet-400", next: "delivered", nextLabel: "Delivered" },
  delivered: { label: "Delivered", badge: "bg-emerald-100 text-emerald-900", rowTone: "border-l-emerald-500" },
  cancelled: { label: "Cancelled", badge: "bg-stone-200 text-stone-700", rowTone: "border-l-stone-300" },
};

/** Colour of the next-step button, by current status. */
const NEXT_TONE: Partial<Record<DeliveryStatus, string>> = {
  new: "bg-amber-600 hover:bg-amber-700",
  confirmed: "bg-sky-700 hover:bg-sky-800",
  picked_up: "bg-emerald-700 hover:bg-emerald-800",
};

/** Waiting for the parcel to reach the pickup point (riders not alerted yet). */
const awaitingArrival = (row: DeliveryOrderRow) =>
  row.holdFor === "at-pickup" && !row.arrivedAt && row.status !== "cancelled" && row.status !== "delivered";

/** The rider tapped Delivered and nobody has checked with the customer yet. */
const awaitingConfirm = (row: DeliveryOrderRow) =>
  row.status === "delivered" && Boolean(row.riderPhone) && !row.deliveryConfirmedAt && !row.riderPaidAt;

const FILTERS: { id: "open" | DeliveryStatus | "unpaid" | "arriving" | "all"; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "arriving", label: "Not at pickup yet" },
  { id: "new", label: "New" },
  { id: "confirmed", label: "Confirmed" },
  { id: "picked_up", label: "On the way" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
  { id: "unpaid", label: "Unpaid" },
  { id: "all", label: "All" },
];

const OPEN: DeliveryStatus[] = ["new", "confirmed", "picked_up"];
const REFRESH_MS = 30_000;

const SIZE_LABEL = { small: "Small", medium: "Medium", large: "Large" } as const;

/** 0XX XXX XXXX → 233XXXXXXXXX for wa.me links. */
function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233")) return digits;
  if (digits.startsWith("0")) return `233${digits.slice(1)}`;
  return digits;
}

/**
 * Tracking code (customer), pickup code (business ↔ rider) and the rider.
 * Assigning a rider texts them the pickup details and the pickup code.
 */
function CodesAndRider({
  row,
  sample,
  riders,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  riders: DeliveryRiderRow[];
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(row.riderName ?? "");
  const [phone, setPhone] = useState(row.riderPhone ?? "");
  const activeRiders = riders.filter((r) => r.status === "active");
  const pickedId = activeRiders.find((r) => phoneDigits(r.phone) === phoneDigits(phone))?.id ?? "";
  const [saving, setSaving] = useState(false);
  const closed = row.status === "delivered" || row.status === "cancelled";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2 || !/^[+0-9 ]{9,16}$/.test(phone.trim())) {
      await showValidationAlert({ title: "Check the rider details", text: "Enter the rider's name and a phone number like 024 123 4567." });
      return;
    }
    if (sample) {
      onSaved({ ...row, riderName: name.trim(), riderPhone: phone.trim(), riderAssignedAt: new Date().toISOString() });
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const updated = await assignDeliveryRiderApi(row.id, { riderName: name.trim(), riderPhone: phone.trim() });
      onSaved(updated);
      setEditing(false);
      await showSuccessAlert({
        title: "Rider assigned",
        text: updated.riderSmsSent
          ? `${updated.riderName} got an SMS with the pickup details and pickup code ${updated.pickupCode}.`
          : `Saved, but the SMS to ${updated.riderName} didn't go through. Share pickup code ${updated.pickupCode} with them.`,
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not assign rider", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  const tile = "rounded-xl bg-stone-50 px-3 py-2.5 ring-1 ring-stone-200/70";
  const tileLabel = "font-display flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400";

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <a href={row.trackUrl} target="_blank" rel="noopener noreferrer" className={cn(tile, "group hover:ring-stone-300")}>
          <span className={tileLabel}>
            <Link2 className="size-3" /> Tracking
          </span>
          <span className="font-display mt-0.5 block text-sm font-bold tracking-wide text-stone-900 group-hover:underline">
            {row.reference}
          </span>
        </a>
        <div className={tile}>
          <span className={tileLabel}>
            <KeyRound className="size-3" /> Pickup code
          </span>
          <span className="font-display mt-0.5 block text-sm font-bold tracking-[0.3em] text-stone-900">{row.pickupCode ?? "—"}</span>
        </div>
        <div className={cn(tile, "col-span-2 sm:col-span-1")}>
          <span className={tileLabel}>
            <Bike className="size-3" /> Rider
          </span>
          {row.riderName ? (
            <span className="mt-0.5 flex items-center justify-between gap-1">
              <span className="font-display truncate text-sm font-bold text-stone-900">{row.riderName}</span>
              {!closed && !editing && (
                <button type="button" onClick={() => setEditing(true)} className="font-body shrink-0 text-[11px] font-semibold text-stone-500 hover:underline">
                  Change
                </button>
              )}
            </span>
          ) : closed ? (
            <span className="font-body mt-0.5 block text-sm text-stone-400">None</span>
          ) : (
            !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="font-display mt-0.5 inline-flex items-center gap-1 text-sm font-bold text-[#1f7a6c] hover:underline"
              >
                <UserPlus className="size-3.5" /> Assign
              </button>
            )
          )}
        </div>
      </div>

      {editing && (
        <form onSubmit={(e) => void save(e)} className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200/70">
          {activeRiders.length > 0 && (
            <select
              value={pickedId}
              onChange={(e) => {
                const picked = activeRiders.find((r) => r.id === e.target.value);
                setName(picked?.name ?? "");
                setPhone(picked?.phone ?? "");
              }}
              className="font-body min-w-[180px] flex-1 rounded-lg border border-stone-200 bg-white px-2 py-2 text-xs outline-none focus:border-stone-400"
              aria-label="Choose a rider"
            >
              <option value="">Choose a rider…</option>
              {activeRiders.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.code} · {r.area}
                </option>
              ))}
            </select>
          )}
          {(activeRiders.length === 0 || !pickedId) && (
            <>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rider's name"
                className="font-body min-w-[130px] flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-stone-400"
                autoFocus={activeRiders.length === 0}
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone"
                type="tel"
                inputMode="tel"
                className="font-body w-[130px] rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-stone-400"
              />
            </>
          )}
          <button
            type="submit"
            disabled={saving}
            className="font-display inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-2 text-[11px] font-bold text-white disabled:opacity-60"
          >
            {saving && <Loader2 className="size-3 animate-spin" />}
            Assign & text rider
          </button>
          <button type="button" onClick={() => setEditing(false)} className="font-body px-1 text-[11px] font-semibold text-stone-500 hover:underline">
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}

const phoneDigits = (p: string) => p.replace(/\D/g, "").replace(/^233/, "0");

const METHOD_LABEL: Record<PaymentMethod, string> = { momo: "MoMo", cash: "Cash", bank: "Bank", card: "Card" };

const money = (n: number | null | undefined) =>
  n == null ? "—" : `GH₵\u00a0${Number.isInteger(n) ? n : n.toFixed(2)}`;

function priceRange(row: DeliveryOrderRow) {
  if (row.estimateLow == null || row.estimateHigh == null) return null;
  return row.estimateHigh > row.estimateLow ? `GH₵\u00a0${row.estimateLow}–${row.estimateHigh}` : `GH₵ ${row.estimateLow}`;
}

/** Orders that wait for the business to pack before riders are told. */
function PackingChip({ row }: { row: DeliveryOrderRow }) {
  if (awaitingArrival(row)) {
    return (
      <span
        className={cn(
          "font-display inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
          row.packedAt ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800",
        )}
      >
        <Hourglass className="size-3" /> {row.packedAt ? "Coming to pickup" : "Packing"}
      </span>
    );
  }
  if (!row.waitForPacking || row.packedAt || row.status === "cancelled" || row.status === "delivered") return null;
  return (
    <span className="font-display inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
      <Hourglass className="size-3" /> Packing
    </span>
  );
}

function PaymentChip({ row }: { row: DeliveryOrderRow }) {
  if (row.paymentStatus === "paid") {
    return (
      <span className="font-display inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
        <CheckCircle2 className="size-3" /> Paid{row.paymentMethod ? ` · ${METHOD_LABEL[row.paymentMethod]}` : ""}
      </span>
    );
  }
  if (row.status === "cancelled") {
    return <span className="font-body text-[11px] text-stone-400">—</span>;
  }
  return (
    <span className="font-display inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-800">
      <CircleDollarSign className="size-3" /> Unpaid
    </span>
  );
}

/**
 * Price and payment. The business or customer always pays Parcela; Parcela
 * keeps its percentage and owes the rest to the rider (paid out on Revenue).
 */
/** Goods money Parcela collects for a "one payment" business, on top of the delivery fee. */
function GoodsLine({
  row,
  sample,
  paid,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  paid: boolean;
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const [value, setValue] = useState(row.goodsAmount ? String(row.goodsAmount) : "");
  const [saving, setSaving] = useState(false);
  const goods = row.collectGoods ? (row.goodsAmount ?? 0) : 0;

  async function save() {
    const amount = value.trim() === "" ? 0 : Number(value);
    if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
      await showValidationAlert({ title: "Check the goods price", text: "Type the goods price in cedis, e.g. 150." });
      return;
    }
    if (amount === goods) return;
    if (sample) {
      onSaved({ ...row, goodsAmount: amount, collectGoods: amount > 0, amountDue: (row.price ?? 0) + amount });
      return;
    }
    setSaving(true);
    try {
      onSaved(await setOrderGoodsApi(row.id, amount));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  if (paid || row.status === "cancelled") {
    if (!goods) return null;
    return (
      <p className="font-body mt-1 text-[11px] text-stone-600">
        Goods {money(goods)} for the business ·{" "}
        <span className={row.goodsPayout === "paid" ? "text-emerald-700" : "text-amber-700"}>
          {row.goodsPayout === "paid" ? "sent to the business" : row.goodsPayout === "pending" ? "being sent" : "not sent to the business yet"}
        </span>
      </p>
    );
  }
  if (!row.collectGoods && row.goodsAmount == null) {
    return null;
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <label className="relative w-32">
        <span className="font-body pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-400">GH₵</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
          onBlur={() => void save()}
          inputMode="decimal"
          placeholder="Goods"
          aria-label="Goods price"
          disabled={saving}
          className="font-display w-full rounded-lg border border-stone-200 bg-white py-2 pl-10 pr-2 text-sm font-bold outline-none focus:border-stone-400"
        />
      </label>
      <p className="font-body text-[11px] text-stone-600">
        Goods price (one payment). Customer pays <b className="text-stone-900">{money((row.price ?? 0) + goods)}</b>
        {row.price ? "" : " + delivery"}; the goods money goes to the business.
      </p>
    </div>
  );
}

function PaymentPanel({
  row,
  sample,
  commission,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  commission: number;
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const [price, setPrice] = useState(String(row.price ?? row.estimateHigh ?? ""));
  const [method, setMethod] = useState<PaymentMethod>("momo");
  const [saving, setSaving] = useState(false);
  const paid = row.paymentStatus === "paid";
  const pct = paid ? (row.commissionPercent ?? commission) : commission;
  const amount = Number(price);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 5000;
  const preview = valid ? Math.round(amount * pct) / 100 : null;

  async function run(action: "price" | "pay" | "undo") {
    if (action !== "undo" && !valid) {
      await showValidationAlert({ title: "Enter the price", text: "Type the delivery price in whole cedis, e.g. 30." });
      return;
    }
    if (sample) {
      const now = new Date().toISOString();
      if (action === "undo") {
        onSaved({ ...row, paymentStatus: "unpaid", paymentMethod: null, paidAt: null, commissionPercent: null, parcelaShare: null, riderShare: null });
      } else if (action === "price") {
        onSaved({ ...row, price: amount });
      } else {
        const share = Math.round(amount * commission) / 100;
        onSaved({ ...row, price: amount, paymentStatus: "paid", paymentMethod: method, paidAt: now, commissionPercent: commission, parcelaShare: share, riderShare: amount - share });
      }
      return;
    }
    setSaving(true);
    try {
      const updated =
        action === "price"
          ? await setDeliveryPriceApi(row.id, amount)
          : await recordDeliveryPaymentApi(row.id, action === "pay" ? { paid: true, price: amount, method } : { paid: false });
      onSaved(updated);
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  async function sendLink() {
    if (sample) return;
    if (!row.price) {
      await showValidationAlert({ title: "Set the price first", text: "Type the price and click outside the box, then send the link." });
      return;
    }
    setSaving(true);
    try {
      const { smsSent, ...updated } = await sendDeliveryPayLinkApi(row.id);
      onSaved(updated);
      await showSuccessAlert({
        title: smsSent ? "Payment link sent" : "Link made, SMS is off",
        text: smsSent
          ? `${row.customerName} got an SMS to pay GH₵ ${updated.amountDue ?? row.price} by MoMo. It shows as paid here by itself.`
          : `Send this link to ${row.customerName} on WhatsApp: ${updated.payLink ?? ""}`,
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not make the link", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  /** The rider collects money only when the team agreed it for this order. */
  async function switchChoice() {
    const next = row.payChoice === "on-delivery" ? "online" : "on-delivery";
    if (sample) return onSaved({ ...row, payChoice: next });
    setSaving(true);
    try {
      onSaved(await setDeliveryPayChoiceApi(row.id, next));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  const splitText = (p: number, share: number) => (
    <>
      Parcela keeps <b className="text-[#1f7a6c]">{money(share)}</b> ({pct}%) · rider gets <b className="text-stone-800">{money(p - share)}</b>
    </>
  );

  return (
    <div className={cn("rounded-xl px-3 py-3 ring-1", paid ? "bg-emerald-50/70 ring-emerald-200" : "bg-white ring-stone-200")}>
      <p className="font-display flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">
        <Wallet className="size-3" />{" "}
        {row.businessCollects ? `Payment · ${row.businessName} sends Parcela the fee by MoMo` : "Payment · customer pays Parcela online"}
      </p>
      {row.businessCollects && !paid && row.status !== "cancelled" && (
        <p className="font-body mt-1 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
          The customer paid {row.businessName} for everything. Mark paid when {row.businessName}&apos;s MoMo arrives.
        </p>
      )}
      {row.payChoice && !paid && (
        <p className={cn("font-body mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", row.payChoice === "online" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800")}>
          {row.payChoice === "online" ? "Wants to pay online: the link is texted when you set the price" : "Agreed: the rider collects the money"}
        </p>
      )}
      {!paid && !row.businessCollects && row.status !== "cancelled" && row.status !== "delivered" && (
        <button
          type="button"
          disabled={saving}
          onClick={() => void switchChoice()}
          className="font-display ml-2 text-[11px] font-bold text-[#1f7a6c] underline disabled:opacity-60"
        >
          {row.payChoice === "on-delivery" ? "Change to pay online" : "Rider collects (agreed)"}
        </button>
      )}

      <GoodsLine row={row} sample={sample} paid={paid} onSaved={onSaved} />

      {paid ? (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-base font-bold text-stone-900">
              {money(row.price)}{" "}
              <span className="font-body text-xs font-normal text-emerald-800">
                paid{row.paymentMethod ? ` by ${METHOD_LABEL[row.paymentMethod]}` : ""} · {formatPlatformWhen(row.paidAt)}
              </span>
            </p>
            <p className="font-body text-[11px] text-stone-600">
              {row.price != null && row.parcelaShare != null ? splitText(row.price, row.parcelaShare) : null}
              {" · "}
              <span className={row.riderPaidAt ? "text-emerald-700" : "text-amber-700"}>
                {row.riderPaidAt ? "rider paid out" : "rider not paid out yet"}
              </span>
            </p>
          </div>
          {!row.riderPaidAt && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void run("undo")}
              className="font-body text-[11px] font-semibold text-stone-500 hover:underline"
            >
              Undo
            </button>
          )}
        </div>
      ) : row.status === "cancelled" ? (
        <p className="font-body mt-1.5 text-xs text-stone-500">Cancelled: nothing to collect.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="relative w-28">
              <span className="font-body pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-400">GH₵</span>
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
                onBlur={() => valid && amount !== row.price && void run("price")}
                inputMode="numeric"
                placeholder={row.estimateHigh ? String(row.estimateHigh) : "Price"}
                aria-label="Delivery price"
                className="font-display w-full rounded-lg border border-stone-200 bg-white py-2 pl-10 pr-2 text-sm font-bold outline-none focus:border-stone-400"
              />
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="font-body rounded-lg border border-stone-200 bg-white px-2 py-2 text-xs outline-none"
              aria-label="Payment method"
            >
              <option value="momo">MoMo</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="card">Card</option>
            </select>
            <button
              type="button"
              disabled={saving}
              onClick={() => void run("pay")}
              className="font-display inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
              Mark paid
            </button>
          </div>
          {preview != null && <p className="font-body mt-1.5 text-[11px] text-stone-500">{splitText(amount, preview)}</p>}
          {!row.businessCollects && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void sendLink()}
              className="font-display mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-700 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60"
            >
              {row.payLink ? "Send the payment link again" : "Send customer a MoMo payment link (Paystack)"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Next-step buttons for an order. */
function StatusActions({
  row,
  busy,
  onStatus,
  compact = false,
  big = false,
}: {
  row: DeliveryOrderRow;
  busy: boolean;
  onStatus: (row: DeliveryOrderRow, status: DeliveryStatus) => void;
  compact?: boolean;
  /** Full-width, finger-sized buttons (phone cards and sheets). */
  big?: boolean;
}) {
  const meta = STATUS_META[row.status];
  const open = OPEN.includes(row.status);
  const size = big ? "h-10 justify-center rounded-xl px-4 text-sm" : "rounded-lg px-2.5 py-1.5 text-[11px]";
  return (
    <div className={cn("flex items-center gap-1.5", big ? "min-w-0 flex-1" : "shrink-0")}>
      {open && !compact && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatus(row, "cancelled")}
          className="font-body px-1.5 text-xs font-semibold text-stone-500 hover:text-rose-700 hover:underline disabled:opacity-50"
        >
          Cancel order
        </button>
      )}
      {meta.next ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatus(row, meta.next!)}
          className={cn(
            "font-display inline-flex items-center gap-1 whitespace-nowrap font-bold text-white disabled:opacity-60",
            size,
            big && "flex-1",
            NEXT_TONE[row.status],
          )}
        >
          {busy ? <Loader2 className="size-3 animate-spin" /> : <ArrowRight className="size-3" />}
          {meta.nextLabel}
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => onStatus(row, "new")}
          className={cn(
            "font-display inline-flex items-center whitespace-nowrap border border-stone-200 bg-white font-bold text-stone-600 hover:border-stone-300 disabled:opacity-50",
            size,
            big && "flex-1",
          )}
        >
          Reopen
        </button>
      )}
    </div>
  );
}

/** An order that looks like a test: "test" in the item, notes or names. */
function looksLikeTest(row: DeliveryOrderRow) {
  return /\btest(ing)?\b/i.test([row.item, row.notes ?? "", row.customerName, row.businessName].join(" "));
}

/** At-pickup orders: the team ticks "Arrived" when the parcel reaches the pickup point. */
function ArrivalPanel({
  row,
  sample,
  riders,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  riders: DeliveryRiderRow[];
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const active = riders.filter((r) => r.status === "active");
  const [onlyId, setOnlyId] = useState("");
  const only = testing ? active.find((r) => r.id === onlyId) : undefined;
  if (row.arrivedAt) {
    return (
      <p className="font-body flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">
        <CheckCircle2 className="size-3.5 shrink-0" /> At the pickup point since {formatPlatformWhenRelative(row.arrivedAt)}.{" "}
        {row.riderName ? `${row.riderName} has it.` : "Riders have been alerted."}
        {row.businessPickupArea ? ` Brought from ${row.businessPickupArea}.` : ""}
      </p>
    );
  }
  async function arrived() {
    const ok = await showConfirmDialog({
      title: `Is ${row.reference} at the pickup point?`,
      text: only
        ? `Test: only ${only.name} is alerted and sees this order. Other riders don't.`
        : `Only tick this when the parcel from ${row.businessName} is with you at the pickup point. Riders are alerted at once and come to collect it there.`,
      confirmText: only ? `Alert ${only.name}` : "Yes, it's here",
      cancelText: "Not yet",
    });
    if (!ok) return;
    if (sample) {
      onSaved({ ...row, arrivedAt: new Date().toISOString(), packedAt: row.packedAt ?? new Date().toISOString() });
      return;
    }
    setBusy(true);
    try {
      onSaved(await markDeliveryArrivedApi(row.id, only?.id));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50 px-3 py-2.5 ring-1 ring-sky-200">
      <p className="font-body min-w-0 flex-1 text-xs text-sky-900">
        <b className="font-semibold">
          {row.packedAt ? `Packed. ${row.businessName} is bringing it to the pickup point.` : `Waiting for ${row.businessName} to pack and bring it.`}
        </b>{" "}
        Riders aren&apos;t alerted until you tick it here.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void arrived()}
        className="font-display inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}{" "}
        {only ? `Arrived, alert ${only.name.split(" ")[0]} only` : "Arrived, call riders"}
      </button>
      <div className="w-full">
        {testing ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-sky-200 pt-2">
            <span className="font-body text-[11px] font-semibold text-sky-900">Test: alert only</span>
            <select
              id={`only-rider-${row.id}`}
              value={onlyId}
              onChange={(e) => setOnlyId(e.target.value)}
              className="font-body h-9 min-w-0 flex-1 rounded-lg border border-sky-200 bg-white px-2 text-sm text-stone-900"
            >
              <option value="">Choose a rider</option>
              {active.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.area}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setTesting(false);
                setOnlyId("");
              }}
              className="font-body text-[11px] font-semibold text-sky-800 underline"
            >
              Alert everyone instead
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setTesting(true)} className="font-body text-[11px] font-semibold text-sky-800 underline">
            Testing? Alert one rider only
          </button>
        )}
      </div>
    </div>
  );
}

/** "Packed, call rider": until it's pressed, riders don't see the order. */
function PackingPanel({
  row,
  sample,
  riders,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  riders: DeliveryRiderRow[];
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const [busy, setBusy] = useState(false);
  if (!row.waitForPacking || row.status === "cancelled" || row.status === "delivered") return null;
  if (row.holdFor === "at-pickup") return <ArrivalPanel row={row} sample={sample} riders={riders} onSaved={onSaved} />;
  if (row.packedAt) {
    return (
      <p className="font-body flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">
        <CheckCircle2 className="size-3.5 shrink-0" /> Packed {formatPlatformWhenRelative(row.packedAt)}.{" "}
        {row.riderName ? `${row.riderName} has it.` : "Riders have been alerted."}
      </p>
    );
  }
  async function pack() {
    const ok = await showConfirmDialog({
      title: `Is ${row.reference} packed?`,
      text: `Only do this when ${row.businessName} says the parcel is ready. Riders in ${row.city} are alerted at once.`,
      confirmText: "Packed, call rider",
      cancelText: "Not yet",
    });
    if (!ok) return;
    if (sample) {
      onSaved({ ...row, packedAt: new Date().toISOString() });
      return;
    }
    setBusy(true);
    try {
      onSaved(await markDeliveryPackedApi(row.id));
    } catch (err) {
      await showValidationAlert({ title: "Could not call a rider", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 ring-1 ring-amber-200">
      <p className="font-body min-w-0 flex-1 text-xs text-amber-900">
        <b className="font-semibold">Waiting for {row.businessName} to pack.</b> Riders aren&apos;t alerted yet. The business taps the
        link in its SMS, or press the button for them.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void pack()}
        className="font-display inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Bike className="size-3.5" />} Packed, call rider
      </button>
    </div>
  );
}

/**
 * Orders customers placed on a business's website that the business hasn't packed and
 * sent yet. Nothing for the team to do: it is here so a paid order is never forgotten.
 */
/** One delivery to check: call the customer, then release the rider's money. */
function ConfirmDelivery({ row, sample, onSaved }: { row: DeliveryOrderRow; sample: boolean; onSaved: (row: DeliveryOrderRow) => void }) {
  const [busy, setBusy] = useState(false);
  const rider = row.riderName ?? "The rider";
  const share = row.riderShare != null ? money(row.riderShare) : "their share";

  async function confirm() {
    const ok = await showConfirmDialog({
      title: `Did ${row.customerName} get the parcel?`,
      text: `Confirm only after you called ${row.customerPhone}. ${row.paymentStatus === "paid" ? `${rider} gets ${share}.` : `The customer has not paid yet, so ${rider} is paid when the payment comes in.`} This can't be undone.`,
      confirmText: "Yes, confirm",
      cancelText: "Not yet",
    });
    if (!ok) return;
    if (sample) return onSaved({ ...row, deliveryConfirmedAt: new Date().toISOString() });
    setBusy(true);
    try {
      const { payout, ...updated } = await confirmDeliveryApi(row.id);
      onSaved(updated);
      const amount = updated.riderShare != null ? money(updated.riderShare) : "The money";
      await showSuccessAlert({
        title: "Delivery confirmed",
        text: {
          sent: `${amount} is on its way to ${rider}'s MoMo.`,
          wallet: `${amount} is in ${rider}'s wallet but not sent yet. Paystack sends GH₵ 10 or more. Check their wallet on the Riders page.`,
          "owes-cash": `${amount} was taken off the cash ${rider} owes Parcela.`,
          "waiting-payment": `${rider} is paid as soon as this order is paid.`,
        }[payout],
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not confirm", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function notReceived() {
    const ok = await showConfirmDialog({
      title: `${row.customerName} did not get it?`,
      text: `The order goes back to "On the way" and ${rider} is not paid. We text ${rider} to call Parcela, and the customer gets the "on the way" SMS again.`,
      confirmText: "Not received",
      cancelText: "Cancel",
      icon: "warning",
      confirmButtonColor: "#e11d48",
    });
    if (!ok) return;
    if (sample) return onSaved({ ...row, status: "picked_up" });
    setBusy(true);
    try {
      onSaved(await updateDeliveryStatusApi(row.id, "picked_up"));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-display text-sm font-bold text-stone-900">
          {rider} says {row.customerName} got the parcel
        </p>
        <p className="font-body text-xs text-stone-600">
          {row.reference} · {row.item} · {row.dropoffArea} · {row.paymentStatus === "paid" ? `rider gets ${share}` : "not paid yet"}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <a
          href={`tel:${row.customerPhone.replace(/\s/g, "")}`}
          className="font-display inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-800"
        >
          <Phone className="size-3.5" /> Call {row.customerPhone}
        </a>
        <button
          type="button"
          disabled={busy}
          onClick={() => void confirm()}
          className="font-display inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />} Confirm, pay rider
        </button>
        <button type="button" disabled={busy} onClick={() => void notReceived()} className="font-body px-1 text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60">
          Not received
        </button>
      </div>
    </div>
  );
}

function WithBusinessPanel({ rows, onSent }: { rows: DeliveryOrderRow[]; onSent: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  if (rows.length === 0) return null;
  async function send(row: DeliveryOrderRow) {
    const ok = await showConfirmDialog({
      title: `Send ${row.reference} for ${row.businessName}?`,
      text:
        row.payChoice === "online" && row.paymentStatus !== "paid"
          ? "The customer has not paid online yet. Only do this when the business says the parcel is packed."
          : "Only do this when the business says the parcel is packed.",
      confirmText: "Packed, send it",
      cancelText: "Not yet",
    });
    if (!ok) return;
    setBusyId(row.id);
    try {
      await markDeliveryPackedApi(row.id);
      onSent();
    } catch (err) {
      await showValidationAlert({ title: "Could not send it", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setBusyId(null);
    }
  }
  return (
    <details className="rounded-2xl border border-stone-200 bg-white shadow-sm">
      <summary className="font-display flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-bold text-stone-800">
        <Hourglass className="size-4 text-stone-400" /> Still with the business ({rows.length})
        <span className="font-body hidden text-xs font-normal text-stone-500 sm:inline">Not packed and sent to Parcela yet. Riders can&apos;t see these.</span>
      </summary>
      <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto border-t border-stone-100">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-sm font-bold text-stone-900">
                {row.businessName} <span className="font-body font-normal text-stone-500">{row.reference}</span>
              </p>
              <p className="font-body truncate text-xs text-stone-500">
                {row.item} for {row.customerName}, {row.dropoffArea} · {formatPlatformWhenRelative(row.createdAt)}
              </p>
            </div>
            <span
              className={cn(
                "font-display rounded-full px-2 py-0.5 text-[11px] font-bold",
                row.paymentStatus === "paid" ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-600",
              )}
            >
              {row.paymentStatus === "paid" ? "Paid" : row.businessCollects ? "Paid to business" : row.payChoice === "on-delivery" ? "Pays rider" : "Not paid yet"}
            </span>
            <a href={`tel:${row.businessPhone}`} aria-label={`Call ${row.businessName}`} className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:border-stone-300">
              <Phone className="size-3.5" />
            </a>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => void send(row)}
              className="font-display inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:border-stone-300 disabled:opacity-60"
            >
              {busyId === row.id ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Send for them
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function OrderDetails({
  row,
  sample,
  commission,
  riders,
  onSaved,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  commission: number;
  riders: DeliveryRiderRow[];
  onSaved: (row: DeliveryOrderRow) => void;
}) {
  const stop = (
    dot: string,
    label: string,
    name: string,
    area: string,
    address: string | null | undefined,
    phone: string,
  ) => (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      <span className={cn("relative z-10 mt-1 size-2.5 shrink-0 rounded-full ring-4 ring-white", dot)} />
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">{label}</p>
          <p className="font-display text-sm font-bold text-stone-900">{name}</p>
          <p className="font-body text-xs text-stone-600">
            <b className="font-semibold text-stone-800">{area}</b>
            {address ? ` · ${address}` : ""}
          </p>
        </div>
        <span className="flex shrink-0 gap-1.5">
          <a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700" aria-label={`Call ${name}`}>
            <Phone className="size-3" /> {phone}
          </a>
          <a
            href={`https://wa.me/${waNumber(phone)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-800"
            aria-label={`WhatsApp ${name}`}
          >
            <MessageCircle className="size-3.5" />
          </a>
        </span>
      </div>
    </li>
  );

  return (
    <div className="space-y-3">
      {awaitingConfirm(row) && (
        <div className="rounded-xl bg-amber-50 px-3 py-3 ring-1 ring-amber-300">
          <ConfirmDelivery row={row} sample={sample} onSaved={onSaved} />
        </div>
      )}
      {row.status === "delivered" && row.deliveryConfirmedAt && (
        <p className="font-body flex items-center gap-1.5 text-xs text-emerald-800">
          <CheckCircle2 className="size-3.5" /> Confirmed with the customer {formatPlatformWhen(row.deliveryConfirmedAt)}
          {row.deliveryConfirmedBy ? ` by ${row.deliveryConfirmedBy}` : ""}
        </p>
      )}
      <PackingPanel row={row} sample={sample} riders={riders} onSaved={onSaved} />
      <div className="rounded-xl bg-white px-3 py-3 ring-1 ring-stone-200">
        <ol className="relative before:absolute before:bottom-6 before:left-[4px] before:top-2 before:w-px before:bg-stone-200">
          {stop("bg-amber-500", "Pick up", row.businessName, row.pickupArea, row.pickupAddress, row.businessPhone)}
          {stop("bg-emerald-600", "Deliver to", row.customerName, row.dropoffArea, row.dropoffAddress, row.customerPhone)}
        </ol>
        <p className="font-body mt-3 flex items-start gap-1.5 border-t border-stone-100 pt-2.5 text-xs text-stone-600">
          <Package className="mt-0.5 size-3.5 shrink-0 text-stone-400" />
          <span className="min-w-0 break-words">
            {row.item} · {SIZE_LABEL[row.size]}
            {row.notes ? <span className="text-stone-500"> · “{row.notes}”</span> : null}
          </span>
        </p>
      </div>
      {row.rating && (
        <div
          className={cn(
            "rounded-xl px-3 py-3 ring-1",
            row.rating.stars <= 2 || row.rating.problem ? "bg-rose-50 ring-rose-200" : "bg-white ring-stone-200",
          )}
        >
          <p className="font-display text-[10px] font-bold uppercase tracking-wide text-stone-500">Customer rating</p>
          <p className="mt-1 text-base text-amber-500" aria-label={`${row.rating.stars} out of 5`}>
            {"★".repeat(row.rating.stars)}
            <span className="text-stone-300">{"★".repeat(5 - row.rating.stars)}</span>
          </p>
          {row.rating.comment && <p className="font-body mt-1 text-xs text-stone-700">“{row.rating.comment}”</p>}
          {row.rating.problem && (
            <p className="font-body mt-1.5 text-xs font-semibold text-rose-800">Problem: {row.rating.problem}</p>
          )}
        </div>
      )}
      <CodesAndRider row={row} sample={sample} riders={riders} onSaved={onSaved} />
      <PaymentPanel key={`${row.id}-${row.paymentStatus}`} row={row} sample={sample} commission={commission} onSaved={onSaved} />
    </div>
  );
}

/** One order's full details, opened from the table's View button. */
function OrderModal({
  row,
  sample,
  commission,
  riders,
  busy,
  onSaved,
  onStatus,
  onLabel,
  onDelete,
  onClose,
}: {
  row: DeliveryOrderRow;
  sample: boolean;
  commission: number;
  riders: DeliveryRiderRow[];
  busy: boolean;
  onSaved: (row: DeliveryOrderRow) => void;
  onStatus: (row: DeliveryOrderRow, status: DeliveryStatus) => void;
  onLabel: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const meta = STATUS_META[row.status];
  const relative = formatPlatformWhenRelative(row.createdAt);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={`Order · ${formatPlatformWhen(row.createdAt)}${relative ? ` · ${relative}` : ""}`}
      title={row.reference}
      subtitle={`${row.businessName} → ${row.customerName}`}
      maxWidthClass="max-w-2xl"
      leading={
        <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
          <Package className="size-5" />
        </span>
      }
      footer={
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("font-display rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.badge)}>
              {meta.label}
            </span>
            <PaymentChip row={row} />
            <PackingChip row={row} />
          </div>
          <div className="flex gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onDelete}
              disabled={busy}
              aria-label={`Delete ${row.reference}`}
              title="Delete this order (test orders)"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-white px-3 text-rose-700 hover:bg-rose-50 disabled:opacity-60"
            >
              <Trash2 className="size-4" />
            </button>
            {row.status !== "cancelled" && (
              <button
                type="button"
                onClick={onLabel}
                className="font-display inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-sm font-bold text-stone-700 hover:border-stone-300"
              >
                <Tag className="size-4" /> Label
              </button>
            )}
            <StatusActions row={row} busy={busy} onStatus={onStatus} big />
          </div>
        </div>
      }
    >
      <OrderDetails row={row} sample={sample} commission={commission} riders={riders} onSaved={onSaved} />
    </PlatformModalShell>
  );
}

type InstallPromptEvent =Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Website delivery bookings (/book). Refreshes every 30 seconds. Can be
 * installed on a phone as "Parcela Admin": push notification for every new
 * order, and the app icon shows how many orders are still unconfirmed.
 */
export function PlatformDeliveriesView() {
  const [liveRows, setLiveRows] = useState<DeliveryOrderRow[]>([]);
  const [sampleRows, setSampleRows] = useState<DeliveryOrderRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("open");
  const [testsOnly, setTestsOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pushState, setPushState] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(true);
  const knownIds = useRef<Set<string> | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  /** Team order form: null = closed, "" = open with no business chosen. */
  const [newOrderFor, setNewOrderFor] = useState<string | null>(null);
  /** Label maker: null = closed, otherwise the orders it opens with. */
  const [labelIds, setLabelIds] = useState<string[] | null>(null);
  const [liveCommission, setLiveCommission] = useState(20);
  const [liveRiders, setLiveRiders] = useState<DeliveryRiderRow[]>([]);
  const [withBusiness, setWithBusiness] = useState<DeliveryOrderRow[]>([]);

  const rows = sampleRows ?? liveRows;
  const sample = sampleRows !== null;
  const commission = sample ? SAMPLE_COMMISSION : liveCommission;
  const riders = sample && liveRiders.length === 0 ? SAMPLE_RIDERS : liveRiders;
  const viewing = viewId ? (rows.find((r) => r.id === viewId) ?? null) : null;

  const saveRow = (updated: DeliveryOrderRow) => {
    const swap = (list: DeliveryOrderRow[]) => list.map((r) => (r.id === updated.id ? updated : r));
    if (sample) setSampleRows((prev) => swap(prev ?? []));
    else setLiveRows(swap);
  };

  useEffect(() => {
    void fetchDeliverySettingsApi()
      .then((s) => setLiveCommission(s.commissionPercent))
      .catch(() => undefined);
    void listRidersApi()
      .then(setLiveRiders)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setInstalled(isStandaloneApp());
    void registerPlatformServiceWorker().then(() => getPushState().then(setPushState));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const announce = useCallback((fresh: DeliveryOrderRow[]) => {
    if (fresh.length === 0) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      /* sound is a nice-to-have; the push notification comes from the server */
    }
  }, []);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      void listOrdersWithBusinessApi()
        .then(setWithBusiness)
        .catch(() => undefined);
      try {
        const list = await listDeliveryOrdersApi();
        if (knownIds.current) {
          const known = knownIds.current;
          announce(list.filter((row) => !known.has(row.id)));
        }
        // On localhost, preview with sample orders until real ones exist.
        if (knownIds.current === null && list.length === 0 && process.env.NODE_ENV === "development") {
          setSampleRows((prev) => prev ?? buildSampleOrders());
        }
        knownIds.current = new Set(list.map((row) => row.id));
        setLiveRows(list);
        setError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setError("The deliveries API is not on this server yet. Redeploy the Parcela API, then refresh.");
        } else if (!quiet) {
          setError(err instanceof Error ? err.message : "Could not load deliveries.");
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [announce],
  );

  const openOrder = useCallback(
    (id: string) => {
      setViewId(id);
      void load(true);
    },
    [load],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, REFRESH_MS);
    // Reload straight away when the app comes back to the front or a notification is tapped.
    const onVisible = () => document.visibilityState === "visible" && void load(true);
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === "parcela-refresh-deliveries") void load(true);
      if (e.data?.type === "parcela-open-order" && typeof e.data.orderId === "string") openOrder(e.data.orderId);
    };
    // The header bell asks this page to open an order.
    const onBellOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === "string") openOrder(id);
    };
    // ?order=… comes from a tapped push notification or the bell on another page.
    const fromUrl = new URLSearchParams(window.location.search).get("order");
    if (fromUrl) {
      setViewId(fromUrl);
      window.history.replaceState(null, "", window.location.pathname);
    }
    // ?new=<business id> comes from "Enter an order" on the Businesses page.
    const newFor = new URLSearchParams(window.location.search).get("new");
    if (newFor !== null) {
      setNewOrderFor(newFor);
      window.history.replaceState(null, "", window.location.pathname);
    }
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    window.addEventListener(OPEN_ORDER_EVENT, onBellOpen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
      window.removeEventListener(OPEN_ORDER_EVENT, onBellOpen);
    };
  }, [load, openOrder]);

  // App icon badge + tab title: number of real orders still waiting to be confirmed.
  const liveNewCount = liveRows.filter((r) => r.status === "new").length;
  useEffect(() => {
    if (loading) return;
    setAppBadge(liveNewCount);
    const clean = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = liveNewCount > 0 ? `(${liveNewCount}) ${clean}` : clean;
  }, [liveNewCount, loading]);

  async function turnOnAlerts() {
    if (pushState === "needs-install") {
      await showValidationAlert({
        title: "Add to Home Screen first",
        text: "On iPhone, tap the Share button in Safari, choose “Add to Home Screen”, open Parcela Admin from your Home Screen, sign in, then turn on alerts.",
      });
      return;
    }
    if (pushState === "blocked") {
      await showValidationAlert({
        title: "Notifications are blocked",
        text: "Allow notifications for this site (or the Parcela Admin app) in your phone or browser settings, then try again.",
      });
      return;
    }
    if (pushState === "unsupported") {
      await showValidationAlert({
        title: "Not supported here",
        text: "This browser can't receive push alerts. Use Chrome on Android, or Safari on iPhone with the app added to your Home Screen.",
      });
      return;
    }
    setPushBusy(true);
    try {
      const state = await enablePush();
      setPushState(state);
      if (state === "on") {
        await showSuccessAlert({
          title: "Alerts are on",
          text: "This device will get a notification for every new order. Tap “Send test” to check.",
        });
      } else if (state === "blocked") {
        await showValidationAlert({
          title: "Notifications are blocked",
          text: "Allow notifications in your settings, then try again.",
        });
      }
    } catch (err) {
      await showValidationAlert({
        title: "Could not turn on alerts",
        text: err instanceof Error ? err.message : "Try again in a moment.",
      });
    } finally {
      setPushBusy(false);
    }
  }

  async function turnOffAlerts() {
    setPushBusy(true);
    try {
      setPushState(await disablePush());
    } finally {
      setPushBusy(false);
    }
  }

  async function sendTest() {
    setPushBusy(true);
    try {
      const { sent } = await sendTestDeliveryPushApi();
      if (sent === 0) {
        await showValidationAlert({
          title: "No device got it",
          text: "Turn alerts on again on this device, then send another test.",
        });
      }
    } catch (err) {
      await showValidationAlert({
        title: "Test failed",
        text: err instanceof Error ? err.message : "Try again in a moment.",
      });
    } finally {
      setPushBusy(false);
    }
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setInstallEvent(null);
  }

  async function setStatus(row: DeliveryOrderRow, status: DeliveryStatus) {
    if (sample) {
      setSampleRows((prev) =>
        (prev ?? []).map((r) =>
          r.id === row.id
            ? {
                ...r,
                status,
                updatedAt: new Date().toISOString(),
                timeline: [...r.timeline, { status, at: new Date().toISOString() }],
              }
            : r,
        ),
      );
      return;
    }
    setBusyId(row.id);
    try {
      const updated = await updateDeliveryStatusApi(row.id, status);
      setLiveRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      await showValidationAlert({
        title: "Could not update",
        text: err instanceof Error ? err.message : "Try again in a moment.",
      });
    } finally {
      setBusyId(null);
    }
  }

  const testRows = useMemo(() => rows.filter(looksLikeTest), [rows]);

  /** Deletes orders for good, after a confirm that lists them. */
  async function removeOrders(list: DeliveryOrderRow[]) {
    if (!list.length) return;
    const one = list.length === 1;
    const shown = list.slice(0, 12).map((r) => `${r.reference} · ${r.customerName} · ${r.item}`);
    const ok = await showConfirmDialog({
      title: one ? `Delete ${list[0].reference}?` : `Delete ${list.length} test orders?`,
      text: `${shown.join("\n")}${list.length > 12 ? `\n…and ${list.length - 12} more` : ""}\n\nThey are removed for good, with any rider wallet lines for them. Real orders: don't delete, cancel them instead.`,
      confirmText: one ? "Delete order" : `Delete ${list.length}`,
      cancelText: "Keep",
    });
    if (!ok) return;
    if (sample) {
      const gone = new Set(list.map((r) => r.id));
      setSampleRows((prev) => (prev ? prev.filter((r) => !gone.has(r.id)) : prev));
      setViewId(null);
      return;
    }
    const kept: string[] = [];
    for (const r of list) {
      setBusyId(r.id);
      try {
        await deleteDeliveryOrderApi(r.id);
        setLiveRows((prev) => prev.filter((x) => x.id !== r.id));
      } catch (err) {
        kept.push(`${r.reference}: ${err instanceof Error ? err.message : "could not delete"}`);
      }
    }
    setBusyId(null);
    setViewId(null);
    if (kept.length) {
      await showValidationAlert({ title: "Some orders were kept", text: kept.join("\n") });
    } else {
      setTestsOnly(false);
      await showSuccessAlert({ title: one ? "Order deleted" : `${list.length} orders deleted` });
    }
  }

  const counts = useMemo(() => {
    const today = new Date().toDateString();
    return {
      new: rows.filter((r) => r.status === "new").length,
      active: rows.filter((r) => r.status === "confirmed" || r.status === "picked_up").length,
      deliveredToday: rows.filter(
        (r) => r.status === "delivered" && new Date(r.updatedAt).toDateString() === today,
      ).length,
      today: rows.filter((r) => new Date(r.createdAt).toDateString() === today).length,
    };
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (testsOnly) return looksLikeTest(row);
      if (filter === "open" && !OPEN.includes(row.status)) return false;
      if (filter === "unpaid" && (row.paymentStatus === "paid" || row.status === "cancelled")) return false;
      if (filter === "arriving" && !awaitingArrival(row)) return false;
      if (filter !== "open" && filter !== "unpaid" && filter !== "arriving" && filter !== "all" && row.status !== filter) return false;
      if (!q) return true;
      return [row.reference, row.businessName, row.businessPhone, row.customerName, row.customerPhone, row.pickupArea, row.dropoffArea, row.item]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [rows, filter, query, testsOnly]);

  /** 15 orders a page; a new filter or search starts at page 1. */
  const pager = usePlatformPagination(visible, 15, `${filter}|${query}|${testsOnly}|${sample}`);
  const listTop = useRef<HTMLDivElement>(null);
  const goToPage = (n: number) => {
    pager.setPage(n);
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="operator-portal-main space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">
            Control
          </p>
          <h1 className="font-display mt-1 hidden text-2xl font-bold tracking-tight text-stone-900 md:block">Deliveries</h1>
          <p className="font-body mt-1.5 hidden max-w-2xl text-sm text-stone-600 md:block">
            Every delivery, in every city: booked on useparcela.com/book, sent by business websites and
            stores, booked on a shop&apos;s link, or entered by the team. Refreshes every 30 seconds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setNewOrderFor("")}
            className="font-display inline-flex items-center gap-2 rounded-xl bg-[#1f7a6c] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#133f3e]"
          >
            <PlusCircle className="size-4" />
            New order
          </button>
          <button
            type="button"
            onClick={() => setLabelIds([])}
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 hover:border-stone-300"
          >
            <Tag className="size-4" />
            Labels
          </button>
          {pushState === "on" ? (
            <>
              <button
                type="button"
                onClick={() => void turnOffAlerts()}
                disabled={pushBusy}
                title="Tap to turn alerts off on this device"
                className="font-display inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
              >
                <BellRing className="size-4" />
                Alerts on
              </button>
              <button
                type="button"
                onClick={() => void sendTest()}
                disabled={pushBusy}
                className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 hover:border-stone-300"
              >
                {pushBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                Send test
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void turnOnAlerts()}
              disabled={pushBusy || pushState === null}
              className="font-display inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              style={{ background: "var(--platform-header-gradient)" }}
            >
              {pushBusy ? <Loader2 className="size-4 animate-spin" /> : <Bell className="size-4" />}
              Turn on alerts
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Refresh"
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 hover:border-stone-300"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {!installed && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#1f7a6c]/25 bg-[#dcf3d9]/60 p-4 sm:flex-row sm:items-center">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#133f3e] text-[#88e07b]">
            <Smartphone className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-stone-900">Install Parcela Admin on your phone</p>
            <p className="font-body mt-0.5 text-xs leading-relaxed text-stone-600">
              {installEvent
                ? "Get a notification for every new order, with the number of unconfirmed orders on the app icon."
                : isIos()
                  ? "In Safari, tap Share, then “Add to Home Screen”. Open it from your Home Screen and turn on alerts."
                  : "Open this page in Chrome on your phone, tap ⋮, then “Install app” or “Add to Home screen”. Then turn on alerts."}
            </p>
          </div>
          {installEvent && (
            <button
              type="button"
              onClick={() => void install()}
              className="font-display inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#133f3e] px-4 py-2.5 text-xs font-bold text-white"
            >
              <Download className="size-4" />
              Install app
            </button>
          )}
        </div>
      )}

      {sample && (
        <div className="flex flex-col gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="font-body flex-1 text-xs text-violet-900">
            <b className="font-semibold">Sample orders.</b> Made-up data to preview this page. Nothing is
            saved, and the buttons only change this preview.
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

      {testRows.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="font-body flex-1 text-xs text-rose-900">
            <b className="font-semibold">
              {testRows.length} {testRows.length === 1 ? "order looks" : "orders look"} like a test
            </b>{" "}
            (&quot;test&quot; in the item, notes or names). Check them, then delete. Other test orders: open them and press the bin.
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => setTestsOnly((v) => !v)}
              className="font-display rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-900"
            >
              {testsOnly ? "Show all orders" : "Show them"}
            </button>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => void removeOrders(testRows)}
              className="font-display inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Trash2 className="size-3.5" /> Delete {testRows.length}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "New, not confirmed", value: counts.new, tone: "text-amber-700" },
          { label: "In progress", value: counts.active, tone: "text-violet-700" },
          { label: "Delivered today", value: counts.deliveredToday, tone: "text-emerald-700" },
          { label: "Booked today", value: counts.today, tone: "text-stone-900" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
            <p className="font-body text-xs text-stone-500">{stat.label}</p>
            <p className={cn("font-display mt-0.5 text-xl font-bold sm:mt-1 sm:text-2xl", stat.tone)}>{stat.value}</p>
          </div>
        ))}
      </div>

      {rows.some(awaitingConfirm) && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 shadow-sm">
          <h2 className="font-display flex items-center gap-2 px-4 py-3 text-sm font-bold text-amber-950">
            <Phone className="size-4" /> Call to confirm ({rows.filter(awaitingConfirm).length})
            <span className="font-body hidden text-xs font-normal text-amber-900 sm:inline">The rider is paid only after you confirm.</span>
          </h2>
          <ul className="max-h-96 divide-y divide-amber-200 overflow-y-auto border-t border-amber-200">
            {rows.filter(awaitingConfirm).map((r) => (
              <li key={r.id} className="px-4 py-3">
                <ConfirmDelivery row={r} sample={sample} onSaved={saveRow} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!sample && <WithBusinessPanel rows={withBusiness} onSent={() => void load(true)} />}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                "font-display shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                filter === f.id
                  ? "bg-stone-900 text-white"
                  : "border border-stone-200 bg-white text-stone-600 hover:border-stone-300",
              )}
            >
              {f.label}
              {f.id === "new" && counts.new > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] text-stone-900">{counts.new}</span>
              )}
            </button>
          ))}
        </div>
        <label className="relative block lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order, business, phone…"
            className="font-body w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)]"
          />
        </label>
      </div>

      {loading && rows.length === 0 && !sample ? (
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading deliveries…
        </p>
      ) : error && !sample ? (
        <p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <Bike className="mx-auto size-8 text-stone-300" />
          <p className="font-display mt-3 text-sm font-bold text-stone-700">
            {rows.length === 0 ? "No deliveries yet" : "Nothing here"}
          </p>
          <p className="font-body mt-1 text-xs text-stone-500">
            {rows.length === 0
              ? "Bookings from the website will show up here."
              : "Try another filter or search."}
          </p>
          {rows.length === 0 && !sample && (
            <button
              type="button"
              onClick={() => setSampleRows(buildSampleOrders())}
              className="font-display mt-4 inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 hover:border-stone-300"
            >
              <Eye className="size-4" />
              Show sample orders
            </button>
          )}
        </div>
      ) : (
        <>
          <div ref={listTop} className="scroll-mt-4" />
          {/* Wide screens: colour-coded table; View (or a click on the row) opens the order. */}
          <div className="hidden overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead>
                  <tr style={{ background: "linear-gradient(135deg, #12324a 0%, #1b4d66 55%, #1f7a6c 100%)" }}>
                    {["Order", "Status", "Pick up", "Deliver to", "Rider", "Price", "Payment", "Actions"].map((h, i) => (
                      <th
                        key={i}
                        className="font-display px-3 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/90 first:pl-5 last:pr-4 last:text-right"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pager.pageItems.map((row) => {
                    const meta = STATUS_META[row.status];
                    const relative = formatPlatformWhenRelative(row.createdAt);
                    return (
                        <tr
                          key={row.id}
                          onClick={() => setViewId(row.id)}
                          className={cn(
                            "cursor-pointer border-b border-stone-100 border-l-4 align-top transition-colors last:border-b-0 hover:bg-stone-50/80",
                            meta.rowTone,
                          )}
                        >
                          <td className="px-3 py-3 pl-4">
                            <p className="font-display whitespace-nowrap text-sm font-bold tracking-wide text-stone-900">{row.reference}</p>
                            {SOURCE_TAG[row.source] && (
                              <span
                                title={SOURCE_TAG[row.source]!.title}
                                className={cn(
                                  "font-display mt-0.5 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ring-1",
                                  SOURCE_TAG[row.source]!.tone,
                                )}
                              >
                                {SOURCE_TAG[row.source]!.label}
                                {row.externalRef ? ` #${row.externalRef}` : ""}
                              </span>
                            )}
                            {row.rating && (
                              <span
                                title={row.rating.problem ? "Customer reported a problem" : "Customer rating"}
                                className={cn(
                                  "font-display ml-1 mt-0.5 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold ring-1",
                                  row.rating.stars <= 2 || row.rating.problem
                                    ? "bg-rose-50 text-rose-800 ring-rose-200"
                                    : "bg-amber-50 text-amber-800 ring-amber-200",
                                )}
                              >
                                ★ {row.rating.stars}
                                {row.rating.problem ? " · problem" : ""}
                              </span>
                            )}
                            <p className="font-body mt-0.5 text-[11px] text-stone-400">
                              {formatPlatformWhen(row.createdAt)}
                              {relative ? ` · ${relative}` : ""}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <span className={cn("font-display inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.badge)}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="max-w-[190px] px-3 py-3">
                            <p className="font-display truncate text-sm font-bold text-stone-900">{row.businessName}</p>
                            <p className="font-body truncate text-xs text-stone-500">{row.pickupArea}</p>
                          </td>
                          <td className="max-w-[190px] px-3 py-3">
                            <p className="font-display truncate text-sm font-bold text-stone-900">{row.customerName}</p>
                            <p className="font-body truncate text-xs text-stone-500">{row.dropoffArea}</p>
                          </td>
                          <td className="px-3 py-3">
                            {row.riderName ? (
                              <p className="font-body flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                                <Bike className="size-3.5 text-stone-400" /> {row.riderName}
                              </p>
                            ) : OPEN.includes(row.status) ? (
                              <span className="font-display inline-flex items-center gap-1 rounded-md border border-dashed border-stone-300 px-2 py-0.5 text-[11px] font-bold text-stone-600">
                                <UserPlus className="size-3" /> Assign
                              </span>
                            ) : (
                              <span className="text-xs text-stone-300">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <p className="font-display text-sm font-bold text-stone-900">
                              {row.price != null ? money(row.price) : (priceRange(row) ?? "—")}
                            </p>
                            {row.price == null && priceRange(row) && (
                              <p className="font-body text-[10px] text-stone-400">estimate</p>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span className="flex flex-wrap gap-1">
                              <PaymentChip row={row} />
                              <PackingChip row={row} />
                            </span>
                          </td>
                          <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <StatusActions row={row} busy={busyId === row.id} onStatus={(r, st) => void setStatus(r, st)} compact />
                              <button
                                type="button"
                                onClick={() => setViewId(row.id)}
                                className="font-display inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:border-stone-300 hover:bg-stone-50"
                              >
                                <Eye className="size-3.5" /> View
                              </button>
                              {row.status !== "cancelled" && (
                                <button
                                  type="button"
                                  onClick={() => setLabelIds([row.id])}
                                  aria-label={`Label for ${row.customerName}`}
                                  className="font-display inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:border-stone-300 hover:bg-stone-50"
                                >
                                  <Tag className="size-3.5" /> Label
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Phones: a short card per order. Tap it (or View) for everything else. */}
          <ul className="space-y-2.5 md:hidden">
            {pager.pageItems.map((row) => {
              const meta = STATUS_META[row.status];
              const relative = formatPlatformWhenRelative(row.createdAt);
              const price = row.price != null ? money(row.price) : priceRange(row);
              return (
                <li key={row.id} className={cn("rounded-2xl border border-l-4 border-stone-200 bg-white shadow-sm", meta.rowTone)}>
                  <button type="button" onClick={() => setViewId(row.id)} className="block w-full px-3.5 pb-2.5 pt-3 text-left">
                    <span className="flex items-center gap-2">
                      <span className="font-display text-[15px] font-bold tracking-wide text-stone-900">{row.reference}</span>
                      <span className={cn("font-display rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.badge)}>
                        {meta.label}
                      </span>
                      <span className="font-body ml-auto shrink-0 text-[11px] text-stone-400">{relative}</span>
                    </span>
                    <span className="mt-2 grid grid-cols-[1fr_auto_1fr] items-start gap-2">
                      <span className="min-w-0">
                        <span className="font-display block truncate text-sm font-bold text-stone-900">{row.businessName}</span>
                        <span className="font-body block truncate text-xs text-stone-500">{row.pickupArea}</span>
                      </span>
                      <ArrowRight className="mt-1 size-3.5 text-stone-300" />
                      <span className="min-w-0">
                        <span className="font-display block truncate text-sm font-bold text-stone-900">{row.customerName}</span>
                        <span className="font-body block truncate text-xs text-stone-500">{row.dropoffArea}</span>
                      </span>
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {price && <span className="font-display text-sm font-bold text-stone-900">{price}</span>}
                      <PaymentChip row={row} />
                      <PackingChip row={row} />
                      <span className="font-body flex items-center gap-1 text-xs text-stone-500">
                        <Bike className="size-3.5 text-stone-400" />
                        {row.riderName ?? (OPEN.includes(row.status) ? "No rider yet" : "—")}
                      </span>
                      {SOURCE_TAG[row.source] && (
                        <span
                          className={cn(
                            "font-display rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ring-1",
                            SOURCE_TAG[row.source]!.tone,
                          )}
                        >
                          {SOURCE_TAG[row.source]!.label}
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="flex items-center gap-2 border-t border-stone-100 px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => setViewId(row.id)}
                      className="font-display inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-sm font-bold text-stone-700 active:bg-stone-50"
                    >
                      <Eye className="size-4" /> View
                    </button>
                    {row.status !== "cancelled" && (
                      <button
                        type="button"
                        onClick={() => setLabelIds([row.id])}
                        aria-label={`Label for ${row.customerName}`}
                        className="font-display inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-sm font-bold text-stone-700 active:bg-stone-50"
                      >
                        <Tag className="size-4" /> Label
                      </button>
                    )}
                    <StatusActions row={row} busy={busyId === row.id} onStatus={(r, st) => void setStatus(r, st)} compact big />
                  </div>
                </li>
              );
            })}
          </ul>

          <PlatformTablePagination
            currentPage={pager.currentPage}
            totalPages={pager.totalPages}
            pageStart={pager.pageStart}
            pageEnd={pager.pageEnd}
            totalItems={pager.totalItems}
            onPageChange={goToPage}
            className="rounded-2xl border border-stone-200 bg-white shadow-sm"
          />
        </>
      )}

      {newOrderFor !== null && (
        <TeamOrderModal
          presetBusinessId={newOrderFor || null}
          sample={sample}
          onClose={() => setNewOrderFor(null)}
          onCreated={(id) => {
            setNewOrderFor(null);
            openOrder(id);
          }}
        />
      )}
      {viewing && (
        <OrderModal
          row={viewing}
          sample={sample}
          commission={commission}
          riders={riders}
          busy={busyId === viewing.id}
          onSaved={saveRow}
          onStatus={(r, st) => void setStatus(r, st)}
          onLabel={() => {
            setLabelIds([viewing.id]);
            setViewId(null);
          }}
          onDelete={() => void removeOrders([viewing])}
          onClose={() => setViewId(null)}
        />
      )}
      {labelIds !== null && <LabelMakerModal orders={rows} initialIds={labelIds} onClose={() => setLabelIds(null)} />}
    </main>
  );
}
