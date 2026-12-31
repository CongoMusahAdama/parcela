"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bike,
  Camera,
  Eye,
  FileSignature,
  IdCard,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Printer,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { RiderAvatar, RiderCardBack, RiderCardFront, RiderCardPrintSheet } from "@/components/platform/RiderIdCard";
import { buildSampleOrders, buildSampleRiders } from "@/lib/delivery-samples";
import {
  createRiderApi,
  listDeliveryOrdersApi,
  listRidersApi,
  updateRiderApi,
  type DeliveryOrderRow,
  type DeliveryRiderRow,
  type RiderDecision,
  type RiderStatus,
  reviewRiderApi,
  decideRiderMomoApi,
  decideRiderPhotoApi,
  sendRiderLoginApi,
  saveRiderDocumentApi,
  askBikePhotosApi,
  deleteRiderApi,
} from "@/lib/platform-api";
import { RiderFormModal, type RiderFormResult } from "@/components/platform/AdminRiderForm";
import { LetterPreview } from "@/components/platform/BusinessContract";
import { buildRiderAgreement } from "@/lib/rider-agreement";
import { RiderApplication } from "@/components/platform/RiderApplication";
import { RiderWalletPanel } from "@/components/platform/RiderWalletPanel";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { showConfirmDialog, showNotePrompt, showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { bikePhotosDay, missingBikePhotos } from "@/lib/bike-photos";
import { cn } from "@/lib/utils";

const TABLE_HEAD_BG = "linear-gradient(135deg, #12324a 0%, #1b4d66 55%, #1f7a6c 100%)";

const STATUS_FILTERS: { id: RiderStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "To review" },
  { id: "applicant", label: "Still applying" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "suspended", label: "Deactivated" },
  { id: "rejected", label: "Rejected" },
];

const STATUS_META: Record<RiderStatus, { label: string; tone: string; row: string }> = {
  active: { label: "Active", tone: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200", row: "border-l-emerald-500" },
  suspended: { label: "Deactivated", tone: "bg-rose-50 text-rose-700 ring-1 ring-rose-200", row: "border-l-rose-400" },
  pending: { label: "To review", tone: "bg-sky-50 text-sky-800 ring-1 ring-sky-200", row: "border-l-sky-500" },
  applicant: { label: "Still applying", tone: "bg-stone-100 text-stone-600 ring-1 ring-stone-200", row: "border-l-stone-300" },
  paused: { label: "Paused", tone: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", row: "border-l-amber-400" },
  rejected: { label: "Rejected", tone: "bg-stone-100 text-stone-500 ring-1 ring-stone-200", row: "border-l-stone-400" },
};

const DECISION_LABEL: Record<RiderDecision, string> = {
  approve: "Approved",
  reject: "Rejected",
  pause: "Paused",
  suspend: "Deactivated",
  reactivate: "Active again",
};

const money = (n: number) => `GH₵ ${Number.isInteger(n) ? n : n.toFixed(2)}`;
const phoneKey = (p: string) => p.replace(/\D/g, "").replace(/^233/, "0");
const waNumber = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.startsWith("0") ? `233${d.slice(1)}` : d;
};

const DAY_MS = 86_400_000;
/** Riders who joined (or finished the motorbike step) but have not added all 4 motorbike photos. */
const needsBikePhotos = (r: DeliveryRiderRow) =>
  (["pending", "active", "paused"].includes(r.status) || (r.status === "applicant" && (r.steps ?? []).includes("bike"))) &&
  missingBikePhotos(r.documents).length > 0;
const bikePhotosLate = (r: DeliveryRiderRow) => Boolean(r.bikePhotosDueAt && new Date(r.bikePhotosDueAt) < new Date());
/** Not asked yet, or their time is up and nobody reminded them today. Same rule as the server. */
const canAskBikePhotos = (r: DeliveryRiderRow) =>
  needsBikePhotos(r) &&
  (!r.bikePhotosDueAt || bikePhotosLate(r)) &&
  (!r.bikePhotosAskedAt || Date.now() - new Date(r.bikePhotosAskedAt).getTime() > DAY_MS);

type RiderStats = { done: number; active: number; week: number; owed: number; earned: number; recent: DeliveryOrderRow[]; stars: number | null; rated: DeliveryOrderRow[] };
const EMPTY_STATS: RiderStats = { done: 0, active: 0, week: 0, owed: 0, earned: 0, recent: [], stars: null, rated: [] };

function statsFor(orders: DeliveryOrderRow[]): RiderStats {
  const weekAgo = Date.now() - 7 * 86_400_000;
  const s = { ...EMPTY_STATS, recent: [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6) };
  for (const o of orders) {
    if (o.status === "delivered") {
      s.done += 1;
      if (new Date(o.updatedAt).getTime() > weekAgo) s.week += 1;
    }
    if (o.status === "confirmed" || o.status === "picked_up") s.active += 1;
    if (o.paymentStatus === "paid" && o.riderShare != null) {
      s.earned += o.riderShare;
      if (!o.riderPaidAt) s.owed += o.riderShare;
    }
  }
  s.rated = orders.filter((o) => o.rating).sort((a, b) => b.rating!.at.localeCompare(a.rating!.at));
  if (s.rated.length) s.stars = s.rated.reduce((n, o) => n + o.rating!.stars, 0) / s.rated.length;
  return s;
}

/** The rider's average from customers, e.g. "★ 4.8 (12)". */
function Stars({ stats, className }: { stats: RiderStats; className?: string }) {
  if (stats.stars == null) return <span className={cn("text-stone-400", className)}>No stars yet</span>;
  return (
    <span className={cn("whitespace-nowrap font-bold", stats.stars < 3 ? "text-rose-700" : "text-amber-600", className)}>
      ★ {stats.stars.toFixed(1)} <span className="font-normal text-stone-500">({stats.rated.length})</span>
    </span>
  );
}

// ── Add / edit form ─────────────────────────────────────────────────────────

// ── Profile + ID card ───────────────────────────────────────────────────────

function ProfileModal({
  rider,
  stats,
  saving,
  onEdit,
  onPrint,
  onDecision,
  onSendLogin,
  onMomo,
  onPhoto,
  onDownload,
  onAgreement,
  onDelete,
  onClose,
}: {
  rider: DeliveryRiderRow;
  stats: RiderStats;
  saving: boolean;
  onEdit: () => void;
  onPrint: () => void;
  onDecision: (decision: RiderDecision) => void;
  onSendLogin: () => void;
  onMomo: (decision: "approve" | "decline") => void;
  onPhoto: (decision: "approve" | "decline") => void;
  onDownload: () => void;
  onAgreement: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const meta = STATUS_META[rider.status] ?? STATUS_META.applicant;
  const [checked, setChecked] = useState(false);
  const canApprove = rider.status === "pending" || rider.status === "applicant";
  const isApplication = rider.source === "signup" || ["applicant", "pending", "rejected"].includes(rider.status) || (rider.documents ?? []).length > 0;
  const btn = "font-display inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-60";
  const good = cn(btn, "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700");
  const bad = cn(btn, "border-rose-200 bg-white text-rose-700 hover:bg-rose-50");
  const warn = cn(btn, "border-amber-200 bg-white text-amber-800 hover:bg-amber-50");
  const plain = cn(btn, "border-stone-200 bg-white text-stone-700 hover:border-stone-300");
  const actions: { decision: RiderDecision; label: string; cls: string; icon: typeof ShieldCheck }[] =
    rider.status === "pending"
      ? [
          { decision: "reject", label: "Reject", cls: bad, icon: ShieldAlert },
          { decision: "approve", label: "Approve rider", cls: good, icon: ShieldCheck },
        ]
      : rider.status === "applicant"
        ? [
            { decision: "reject", label: "Reject", cls: bad, icon: ShieldAlert },
            ...(rider.source === "signup" ? [] : [{ decision: "approve" as const, label: "Approve rider", cls: good, icon: ShieldCheck }]),
          ]
        : rider.status === "active"
          ? [
              { decision: "pause", label: "Pause", cls: warn, icon: ShieldAlert },
              { decision: "suspend", label: "Deactivate", cls: bad, icon: ShieldAlert },
            ]
          : rider.status === "paused"
            ? [
                { decision: "suspend", label: "Deactivate", cls: bad, icon: ShieldAlert },
                { decision: "reactivate", label: "Make active", cls: good, icon: ShieldCheck },
              ]
            : rider.status === "suspended"
              ? [{ decision: "reactivate", label: "Make active", cls: good, icon: ShieldCheck }]
              : [];
  const info: [string, string | null][] = [
    ["Phone", rider.phone],
    ["Base area", rider.area],
    ["Ghana Card", rider.ghanaCard],
    ["Motorbike", [rider.bikePlate, rider.bikeModel].filter(Boolean).join(" · ") || null],
    ["Emergency contact", [rider.emergencyName, rider.emergencyPhone].filter(Boolean).join(" · ") || null],
    ["Joined", formatPlatformWhen(rider.createdAt)],
  ];

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={`Rider ${rider.code}`}
      title={rider.name}
      subtitle={`${rider.area} · own motorbike${rider.bikePlate ? ` ${rider.bikePlate}` : ""}`}
      maxWidthClass="max-w-4xl"
      leading={<RiderAvatar rider={rider} className="size-12 rounded-xl text-base ring-2 ring-white/30" />}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={cn("font-display rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.tone)}>{meta.label}</span>
          <div className="flex flex-wrap gap-2">
            {saving && <Loader2 className="size-4 animate-spin self-center text-stone-400" />}
            <button type="button" disabled={saving} onClick={onDelete} className={bad} title="Remove this rider for good">
              <Trash2 className="size-3.5" /> Delete
            </button>
            {actions.map((a) => (
              <button
                key={a.decision}
                type="button"
                disabled={saving || (a.decision === "approve" && !checked)}
                title={a.decision === "approve" && !checked ? "Tick the box above first" : undefined}
                onClick={() => onDecision(a.decision)}
                className={a.cls}
              >
                <a.icon className="size-3.5" /> {a.label}
              </button>
            ))}
            {rider.status !== "rejected" && (
              <button type="button" disabled={saving} onClick={onSendLogin} className={plain} title="Give the rider a temporary password; they choose their own after logging in">
                <MessageCircle className="size-3.5" /> {rider.hasLogin ? "Reset password" : "Send app login"}
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              className="font-display inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:border-stone-300"
            >
              <Pencil className="size-3.5" /> Edit profile
            </button>
            <button
              type="button"
              onClick={onPrint}
              disabled={rider.status !== "active"}
              title={rider.status !== "active" ? "Only active riders get a card" : undefined}
              className="font-display inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
              style={{ background: "var(--platform-header-gradient)" }}
            >
              <Printer className="size-3.5" /> Print ID card
            </button>
            <button
              type="button"
              onClick={onDownload}
              disabled={rider.status !== "active"}
              title={rider.status !== "active" ? "Only active riders get a card" : "Save the card as a picture"}
              className="font-display inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:border-stone-300 disabled:opacity-50"
            >
              <Download className="size-3.5" /> Download card
            </button>
          </div>
        </div>
      }
    >
      <p
        className={cn(
          "font-body mb-4 rounded-xl px-3 py-2 text-xs ring-1",
          rider.termsAcceptedAt ? "bg-stone-50 text-stone-700 ring-stone-200" : "bg-amber-50 text-amber-900 ring-amber-200",
        )}
      >
        <b className="font-display">Rider terms:</b>{" "}
        {rider.termsAcceptedAt
          ? `accepted ${formatPlatformWhen(rider.termsAcceptedAt)} (version ${rider.termsVersion ?? "?"})`
          : "not accepted yet. The app asks them to accept before their first order."}{" "}
        <button type="button" onClick={onAgreement} className="font-display inline-flex items-center gap-1 font-bold text-[#1f7a6c] underline">
          <FileSignature className="size-3.5" /> View agreement
        </button>
      </p>
      {needsBikePhotos(rider) && (
        <p className="font-body mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          <b className="font-display">Motorbike photos:</b> missing {missingBikePhotos(rider.documents).map((p) => p.label.toLowerCase()).join(", ")}.{" "}
          {!rider.bikePhotosDueAt
            ? "Not asked yet."
            : bikePhotosLate(rider)
              ? `Late. They were due on ${bikePhotosDay(rider.bikePhotosDueAt)}.`
              : `Asked. Due by ${bikePhotosDay(rider.bikePhotosDueAt)}.`}
        </p>
      )}
      {canApprove && (
        <label className="font-body mb-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-950 ring-1 ring-emerald-200">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-emerald-600" />
          <span>
            <b className="font-display">Before you approve, confirm:</b> I opened every photo below, the face matches the Ghana Card, the names and
            numbers match, no document has expired, and I called the guarantor.
          </span>
        </label>
      )}
      {rider.passwordResetRequestedAt && (
        <div className="font-body mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
          <span>
            <b className="font-display">Forgot their password</b> ({formatPlatformWhen(rider.passwordResetRequestedAt)}). Call to check it&apos;s
            really them, then reset it.
          </span>
          <button type="button" disabled={saving} onClick={onSendLogin} className={good}>
            Reset password
          </button>
        </div>
      )}
      {rider.pendingPhoto && (
        <div className="font-body mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
          <p>
            <b className="font-display">New profile picture:</b> check it is the same person, with the face clear. It goes on the ID card.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-4">
            {[
              { src: rider.photo, text: "Now" },
              { src: rider.pendingPhoto, text: "New" },
            ].map(({ src, text }) => (
              <figure key={text}>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt={`${text}: ${rider.name}`} className="size-28 rounded-xl object-cover ring-1 ring-amber-200" />
                ) : (
                  <span className="flex size-28 items-center justify-center rounded-xl bg-white">No picture</span>
                )}
                <figcaption className="font-display mt-1 text-center font-bold">{text}</figcaption>
              </figure>
            ))}
            <span className="ml-auto flex gap-2">
              <button type="button" disabled={saving} onClick={() => onPhoto("decline")} className={plain}>
                Decline
              </button>
              <button type="button" disabled={saving} onClick={() => onPhoto("approve")} className={good}>
                Approve
              </button>
            </span>
          </div>
        </div>
      )}
      {rider.pendingMomoNumber && (
        <div className="font-body mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          <span>
            <b className="font-display">New MoMo number requested:</b> {rider.pendingMomoNetwork} {rider.pendingMomoNumber}
            {rider.momoNumber ? ` (now ${rider.momoNetwork ?? ""} ${rider.momoNumber})` : ""}. Check it&apos;s in the rider&apos;s own name first.
          </span>
          <span className="flex gap-2">
            <button type="button" disabled={saving} onClick={() => onMomo("decline")} className={plain}>
              Decline
            </button>
            <button type="button" disabled={saving} onClick={() => onMomo("approve")} className={good}>
              Approve
            </button>
          </span>
        </div>
      )}
      {rider.status === "pending" && (
        <p className="font-body mb-4 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
          <b className="font-display">Ready to review.</b> Check the photos match the person and the details, call the guarantor, then approve or
          reject. The rider gets an SMS either way.
        </p>
      )}
      {rider.status === "applicant" && rider.source === "signup" && (
        <p className="font-body mb-4 rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-700">
          This rider is still filling in their application. You can approve once they send it.
        </p>
      )}
      {rider.reviewNote && rider.status !== "active" && (
        <p className="font-body mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <b className="font-display">Reason given:</b> {rider.reviewNote}
        </p>
      )}
      {isApplication && (
        <div className="mb-5">
          <RiderApplication rider={rider} />
        </div>
      )}
      {rider.status !== "applicant" && rider.status !== "pending" && rider.status !== "rejected" && (
        <div className="mb-5">
          <RiderWalletPanel riderId={rider.id} momo={rider.momoNumber ? `${rider.momoNetwork ?? ""} ${rider.momoNumber}`.trim() : null} />
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Customer stars", value: stats.stars == null ? "—" : `★ ${stats.stars.toFixed(1)}` },
              { label: "Delivered", value: String(stats.done) },
              { label: "On jobs now", value: String(stats.active) },
              { label: "Owed to them", value: money(stats.owed) },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-stone-200 bg-white px-3 py-2.5">
                <p className="font-body text-[11px] text-stone-500">{s.label}</p>
                <p className="font-display text-lg font-bold text-stone-900">{s.value}</p>
              </div>
            ))}
          </div>
          <dl className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
            {info.map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 px-3 py-2">
                <dt className="font-body text-xs text-stone-500">{k}</dt>
                <dd className={cn("font-display text-right text-xs font-bold", v ? "text-stone-900" : "text-stone-300")}>{v ?? "Not added"}</dd>
              </div>
            ))}
          </dl>
          <div className="flex gap-2">
            <a
              href={`tel:${rider.phone.replace(/\s/g, "")}`}
              className="font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700"
            >
              <Phone className="size-3.5" /> Call
            </a>
            <a
              href={`https://wa.me/${waNumber(rider.phone)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"
            >
              <MessageCircle className="size-3.5" /> WhatsApp
            </a>
          </div>
          {rider.notes && <p className="font-body rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{rider.notes}</p>}
          {stats.rated.length > 0 && (
            <div>
              <p className="font-display mb-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">What customers said</p>
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
                {stats.rated.slice(0, 5).map((o) => (
                  <li key={o.id} className="px-3 py-2">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm text-amber-500" aria-label={`${o.rating!.stars} out of 5`}>
                        {"★".repeat(o.rating!.stars)}
                        <span className="text-stone-300">{"★".repeat(5 - o.rating!.stars)}</span>
                      </span>
                      <span className="font-body truncate text-[11px] text-stone-500">
                        {o.customerName} · {o.reference}
                      </span>
                    </span>
                    {o.rating!.comment && <span className="font-body block text-xs text-stone-700">“{o.rating!.comment}”</span>}
                    {o.rating!.problem && <span className="font-body block text-xs font-semibold text-rose-800">Problem: {o.rating!.problem}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="font-display mb-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">Recent deliveries</p>
            {stats.recent.length === 0 ? (
              <p className="font-body text-xs text-stone-400">No deliveries yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
                {stats.recent.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0">
                      <span className="font-display block text-xs font-bold text-stone-900">{o.reference}</span>
                      <span className="font-body block truncate text-[11px] text-stone-500">
                        {o.pickupArea} → {o.dropoffArea}
                      </span>
                    </span>
                    <span className="font-display shrink-0 text-[10px] font-bold uppercase tracking-wide text-stone-500">
                      {o.status.replace("_", " ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div>
          <p className="font-display mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">
            <IdCard className="size-3.5" /> ID card · front and back
          </p>
          <div className="flex flex-wrap justify-center gap-4 rounded-2xl bg-stone-100 p-4">
            <RiderCardFront rider={rider} />
            <RiderCardBack rider={rider} />
          </div>
          <p className="font-body mt-2 max-w-[456px] text-[11px] text-stone-500">
            Prints at real card size (54 × 85.6 mm), upright for a lanyard. The QR code opens a Parcela page that shows whether this rider is
            active, so a business can check before handing over a parcel.
          </p>
        </div>
      </div>
    </PlatformModalShell>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

/**
 * Independent riders who deliver for Parcela on their own motorbikes:
 * short profiles, how much work and money they have, and printable ID cards.
 */
export function PlatformRidersView() {
  const [liveRows, setLiveRows] = useState<DeliveryRiderRow[]>([]);
  const [sampleRows, setSampleRows] = useState<DeliveryRiderRow[] | null>(null);
  const [orders, setOrders] = useState<DeliveryOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [viewId, setViewId] = useState<string | null>(null);
  const [editing, setEditing] = useState<DeliveryRiderRow | "new" | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [printing, setPrinting] = useState<DeliveryRiderRow[]>([]);
  /** The rider agreement on screen: a rider's own, or a blank one. */
  const [agreementFor, setAgreementFor] = useState<DeliveryRiderRow | "blank" | null>(null);

  const sample = sampleRows !== null;
  const rows = sampleRows ?? liveRows;
  const viewing = viewId ? (rows.find((r) => r.id === viewId) ?? null) : null;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, orderList] = await Promise.all([listRidersApi(), listDeliveryOrdersApi()]);
      setLiveRows(list);
      setOrders(orderList);
      setError(null);
      if (list.length === 0 && process.env.NODE_ENV === "development") {
        setSampleRows((prev) => prev ?? buildSampleRiders());
        if (orderList.length === 0) setOrders(buildSampleOrders());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load riders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // ?rider=… comes from the Delivery overview's action buttons.
    const fromUrl = new URLSearchParams(window.location.search).get("rider");
    if (fromUrl) {
      setViewId(fromUrl);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [load]);

  // Print once the print sheet (and its QR codes) has rendered.
  useEffect(() => {
    if (printing.length === 0) return;
    const t = window.setTimeout(() => {
      window.print();
      setPrinting([]);
    }, 600);
    return () => window.clearTimeout(t);
  }, [printing]);

  const statsByPhone = useMemo(() => {
    const groups = new Map<string, DeliveryOrderRow[]>();
    for (const o of orders) {
      if (!o.riderPhone) continue;
      const key = phoneKey(o.riderPhone);
      groups.set(key, [...(groups.get(key) ?? []), o]);
    }
    return new Map([...groups].map(([k, list]) => [k, statsFor(list)]));
  }, [orders]);
  const statsOf = (r: DeliveryRiderRow) => statsByPhone.get(phoneKey(r.phone)) ?? EMPTY_STATS;

  const totals = useMemo(() => {
    const all = rows.map((r) => statsByPhone.get(phoneKey(r.phone)) ?? EMPTY_STATS);
    return {
      active: rows.filter((r) => r.status === "active").length,
      onJobs: all.filter((s) => s.active > 0).length,
      week: all.reduce((n, s) => n + s.week, 0),
      owed: all.reduce((n, s) => n + s.owed, 0),
    };
  }, [rows, statsByPhone]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "all" || r.status === filter) &&
        (!q || [r.name, r.code, r.phone, r.area, r.bikePlate].join(" ").toLowerCase().includes(q)),
    );
  }, [rows, filter, query]);

  function replace(updated: DeliveryRiderRow) {
    const swap = (list: DeliveryRiderRow[]) => list.map((r) => (r.id === updated.id ? updated : r));
    if (sample) setSampleRows((prev) => swap(prev ?? []));
    else setLiveRows(swap);
  }

  /** Empty optional fields are sent as "" on edit (clears them) and left out on create. */
  async function submitForm({ input, docs }: RiderFormResult) {
    const target = editing;
    if (!target) return;
    const isNew = target === "new";
    if (sample) {
      const now = new Date().toISOString();
      const clean = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v ? v : null]));
      const fields = { ...clean, name: input.name, phone: input.phone, area: input.area, photo: docs.selfie ?? (isNew ? null : target.photo) };
      if (isNew) {
        const row = {
          ghanaCard: null,
          bikePlate: null,
          bikeModel: null,
          emergencyName: null,
          emergencyPhone: null,
          notes: null,
          ...fields,
          id: `s-${Date.now()}`,
          code: `PR-${String(rows.length + 1).padStart(4, "0")}`,
          status: "applicant",
          source: "admin",
          createdAt: now,
          updatedAt: now,
        } as DeliveryRiderRow;
        setSampleRows((prev) => [row, ...(prev ?? [])]);
        setViewId(row.id);
      } else {
        replace({ ...target, ...(fields as Partial<DeliveryRiderRow>), updatedAt: now });
      }
      setEditing(null);
      return;
    }
    let saved: DeliveryRiderRow | null = null;
    try {
      saved = isNew ? await createRiderApi(input) : await updateRiderApi(target.id, input);
      // Photos go up one at a time (each one is a few hundred KB).
      const kinds = Object.keys(docs);
      for (const kind of kinds) saved = await saveRiderDocumentApi(saved.id, kind, docs[kind]!);
      const row = saved;
      if (isNew) setLiveRows((prev) => [row, ...prev]);
      else replace(row);
      setEditing(null);
      setViewId(row.id);
      if (isNew) {
        const sms = (row as DeliveryRiderRow & { loginSmsSent?: boolean }).loginSmsSent;
        await showSuccessAlert({
          title: `${row.name} added (${row.code})`,
          text:
            row.status === "pending"
              ? "Everything is in. Review their application and approve them when training is done."
              : `${(row.steps ?? []).length} of 7 steps done. ${sms === false ? "SMS is off, so give them their login yourself." : "We texted their login; they finish the rest in the rider app."}`,
        });
      }
    } catch (err) {
      if (saved && isNew) {
        const row = saved;
        setLiveRows((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]));
        setEditing(row);
      }
      await showValidationAlert({
        title: saved ? "Some photos did not save" : "Could not save",
        text: (err instanceof Error ? err.message : "Try again.") + (saved ? " The rider is saved; add the missing photos again." : ""),
      });
    }
  }

  async function decide(r: DeliveryRiderRow, decision: RiderDecision) {
    const first = r.name.split(/\s+/)[0];
    let note: string | undefined;
    if (decision === "approve" || decision === "reactivate") {
      const ok = await showConfirmDialog({
        title: decision === "approve" ? `Approve ${first}?` : `Make ${first} active again?`,
        text:
          decision === "approve"
            ? "They can go online and get orders straight away. We'll text them. Only approve after training and the guarantor call."
            : "They can go online and get orders again. We'll text them.",
        confirmText: decision === "approve" ? "Approve" : "Make active",
      });
      if (!ok) return;
    } else {
      const text = await showNotePrompt({
        title: decision === "reject" ? `Reject ${first}'s application?` : decision === "pause" ? `Pause ${first}?` : `Deactivate ${first}?`,
        text:
          decision === "reject"
            ? "Say why, so they know what to fix. They get it by SMS."
            : decision === "suspend"
              ? "They are logged out and can't use the rider app until you make them active again. Add a reason (optional)."
              : "They won't get new orders until you make them active again. Add a reason (optional).",
        confirmText: decision === "reject" ? "Reject" : decision === "pause" ? "Pause" : "Deactivate",
        required: decision === "reject",
        danger: true,
      });
      if (text === null) return;
      note = text || undefined;
    }
    const status: RiderStatus = { approve: "active", reactivate: "active", reject: "rejected", pause: "paused", suspend: "suspended" }[decision] as RiderStatus;
    if (sample) {
      replace({ ...r, status, reviewNote: note ?? null });
      return;
    }
    setSavingId(r.id);
    try {
      const { smsSent, ...row } = await reviewRiderApi(r.id, decision, note);
      replace({ ...r, ...row });
      await showSuccessAlert({
        title: `${DECISION_LABEL[decision]}: ${r.name}`,
        text: smsSent ? "We texted them." : "SMS is off, so call or WhatsApp them to let them know.",
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  async function removeRider(r: DeliveryRiderRow) {
    const ok = await showConfirmDialog({
      title: `Delete ${r.name}?`,
      text: "Their account, documents and app logins are removed for good. This can't be undone. To stop them for now, use Deactivate instead.",
      confirmText: "Delete rider",
      icon: "warning",
      confirmButtonColor: "#e11d48",
    });
    if (!ok) return;
    if (sample) {
      setSampleRows((prev) => (prev ?? []).filter((x) => x.id !== r.id));
      setViewId(null);
      return;
    }
    setSavingId(r.id);
    try {
      await deleteRiderApi(r.id);
      setLiveRows((list) => list.filter((x) => x.id !== r.id));
      setViewId(null);
      await showSuccessAlert({ title: "Rider deleted", text: `${r.name} has been removed.` });
    } catch (err) {
      await showValidationAlert({ title: "Could not delete", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  async function decideMomo(r: DeliveryRiderRow, decision: "approve" | "decline") {
    if (sample) return;
    setSavingId(r.id);
    try {
      const row = await decideRiderMomoApi(r.id, decision);
      replace({ ...r, ...row });
      await showSuccessAlert({
        title: decision === "approve" ? "MoMo number changed" : "Request declined",
        text: "We texted the rider (if SMS is on).",
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  async function decidePhoto(r: DeliveryRiderRow, decision: "approve" | "decline") {
    if (sample || !r.photoChangeRequestedAt) return;
    setSavingId(r.id);
    try {
      const row = await decideRiderPhotoApi(r.id, decision, r.photoChangeRequestedAt);
      replace({ ...r, ...row });
      await showSuccessAlert({
        title: decision === "approve" ? "Picture changed" : "Picture declined",
        text: decision === "approve" ? "We texted the rider (if SMS is on). Print a new ID card for them." : "We texted the rider (if SMS is on). The old picture stays.",
      });
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  /** Saves the front and back of the card as one picture. */
  async function downloadCard(r: DeliveryRiderRow) {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-10000px;top:0;";
    document.body.appendChild(host);
    const { createRoot } = await import("react-dom/client");
    const { toPng } = await import("html-to-image");
    const root = createRoot(host);
    try {
      root.render(
        <div style={{ display: "flex", gap: 12, padding: 12, background: "#fff" }}>
          <RiderCardFront rider={r} />
          <RiderCardBack rider={r} />
        </div>,
      );
      await new Promise((ok) => setTimeout(ok, 700)); // let the QR code draw
      const url = await toPng(host.firstElementChild as HTMLElement, { pixelRatio: 3, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `Parcela rider card ${r.code}.png`;
      a.click();
    } catch {
      await showValidationAlert({ title: "Could not save the card", text: "Try Print ID card instead." });
    } finally {
      root.unmount();
      host.remove();
    }
  }

  async function sendLogin(r: DeliveryRiderRow) {
    if (sample) return;
    const ok = await showConfirmDialog({
      title: `Reset ${r.name.split(/\s+/)[0]}'s password?`,
      text: "Their old password stops working. They log in to the rider app with it and choose their own.",
      confirmText: "Reset password",
    });
    if (!ok) return;
    setSavingId(r.id);
    try {
      const { smsSent, tempPassword } = await sendRiderLoginApi(r.id);
      await (smsSent
        ? showSuccessAlert({ title: "Password sent", text: "We texted the temporary password. They choose their own after logging in." })
        : showSuccessAlert({
            title: `Temporary password: ${tempPassword ?? "(see SMS)"}`,
            text: `SMS is off, so call ${r.name.split(/\s+/)[0]} on ${r.phone} and read it out. They log in with it, then choose their own.`,
          }));
      void load();
    } catch (err) {
      await showValidationAlert({ title: "Could not send", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  /** One button: SMS and app notification to every rider who still has to add their motorbike photos. */
  async function askBikePhotos() {
    const names = toAsk.map((r) => r.name).join(", ");
    const ok = await showConfirmDialog({
      title: `Ask ${toAsk.length} rider${toAsk.length === 1 ? "" : "s"} for motorbike photos?`,
      text: `${names}. They get an SMS and an app notification, with 3 working days to add the photos. Riders who are already late get a reminder.`,
      confirmText: "Send now",
    });
    if (!ok) return;
    if (sample) return;
    setAsking(true);
    try {
      const { reached, notReached } = await askBikePhotosApi();
      await load();
      if (notReached.length)
        await showValidationAlert({ title: "Some riders did not get it", text: `Call or WhatsApp: ${notReached.join(", ")}. Sent to ${reached.length}.` });
      else await showSuccessAlert({ title: `Sent to ${reached.length} rider${reached.length === 1 ? "" : "s"}`, text: "We'll alert you when each one has added all 4 photos." });
    } catch (err) {
      await showValidationAlert({ title: "Could not send", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setAsking(false);
    }
  }

  const noBikePhotos = rows.filter(needsBikePhotos);
  const toAsk = noBikePhotos.filter(canAskBikePhotos);
  const lateBikePhotos = noBikePhotos.filter(bikePhotosLate);
  const activeRows = rows.filter((r) => r.status === "active");
  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <main className="operator-portal-main space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">Delivery</p>
          <h1 className="font-display mt-1 hidden text-2xl font-bold tracking-tight text-stone-900 md:block">Riders</h1>
          <p className="font-body mt-1.5 hidden max-w-2xl text-sm text-stone-600 md:block">
            Independent riders on their own motorbikes and fuel. We give them the deliveries; each one gets a Parcela ID
            card so businesses know they are from us.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="font-display inline-flex items-center rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-bold text-stone-700"
            aria-label="Refresh"
          >
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          </button>
          <button
            type="button"
            disabled={activeRows.length === 0}
            onClick={() => setPrinting(activeRows)}
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700 disabled:opacity-50"
          >
            <Printer className="size-4" /> Print all cards
          </button>
          <button
            type="button"
            onClick={() => setAgreementFor("blank")}
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700"
          >
            <FileSignature className="size-4" /> Blank agreement
          </button>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="font-display inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
            style={{ background: "var(--platform-header-gradient)" }}
          >
            <Plus className="size-4" /> Add rider
          </button>
        </div>
      </div>

      {sample && (
        <div className="flex flex-col gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="font-body flex-1 text-xs text-violet-900">
            <b className="font-semibold">Sample riders.</b> Made-up data to preview this page. Nothing is saved.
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

      {pendingCount > 0 && filter !== "pending" && (
        <button
          type="button"
          onClick={() => setFilter("pending")}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-left"
        >
          <span className="font-body text-sm text-sky-900">
            <b className="font-display">
              {pendingCount} rider application{pendingCount === 1 ? "" : "s"} waiting for review.
            </b>{" "}
            Check their documents and approve or reject.
          </span>
          <span className="font-display shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white">Review</span>
        </button>
      )}

      {noBikePhotos.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-body flex items-start gap-2.5 text-sm text-amber-950">
            <Camera className="mt-0.5 size-4 shrink-0" />
            <span>
              <b className="font-display">
                {noBikePhotos.length} rider{noBikePhotos.length === 1 ? " has" : "s have"} not added motorbike photos.
              </b>{" "}
              {lateBikePhotos.length > 0
                ? `Late: ${lateBikePhotos.map((r) => r.name).join(", ")}.`
                : toAsk.length > 0
                  ? "Ask them by SMS and app notification. They get 3 working days."
                  : "We have asked them. Waiting for the photos."}
            </span>
          </span>
          {toAsk.length > 0 && (
            <button
              type="button"
              disabled={asking}
              onClick={() => void askBikePhotos()}
              className="font-display inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
            >
              {asking && <Loader2 className="size-3.5 animate-spin" />} Ask {toAsk.length} rider{toAsk.length === 1 ? "" : "s"}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Active riders", value: String(totals.active), icon: ShieldCheck, tone: "text-emerald-700" },
          { label: "Out on deliveries now", value: String(totals.onJobs), icon: Bike, tone: "text-sky-700" },
          { label: "Delivered, 7 days", value: String(totals.week), icon: UserRound, tone: "text-stone-800" },
          { label: "Owed to riders", value: money(totals.owed), icon: Wallet, tone: "text-amber-700" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
            <p className="font-body flex items-center gap-1.5 text-xs text-stone-500">
              <Icon className="size-3.5" /> {label}
            </p>
            <p className={cn("font-display mt-0.5 text-xl font-bold sm:mt-1 sm:text-2xl", tone)}>{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                "font-display shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                filter === f.id ? "bg-stone-900 text-white" : "border border-stone-200 bg-white text-stone-600 hover:border-stone-300",
              )}
            >
              {f.label}
              {f.id !== "all" && rows.some((x) => x.status === f.id) && (
                <span
                  className={cn(
                    "ml-1.5 rounded-full px-1.5 text-[10px]",
                    f.id === "pending" ? "bg-sky-500 text-white" : filter === f.id ? "bg-white/20" : "bg-stone-100 text-stone-500",
                  )}
                >
                  {rows.filter((x) => x.status === f.id).length}
                </span>
              )}
            </button>
          ))}
        </div>
        <label className="relative block lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, ID, phone, plate…"
            className="font-body w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)]"
          />
        </label>
      </div>

      {error && !sample ? (
        <p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : loading && rows.length === 0 ? (
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading riders…
        </p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <Bike className="mx-auto size-8 text-stone-300" />
          <p className="font-display mt-3 text-sm font-bold text-stone-700">{rows.length === 0 ? "No riders yet" : "Nothing here"}</p>
          <p className="font-body mt-1 text-xs text-stone-500">
            {rows.length === 0 ? "Add your first rider to give them deliveries and an ID card." : "Try another filter or search."}
          </p>
          {rows.length === 0 && (
            <button
              type="button"
              onClick={() => setSampleRows(buildSampleRiders())}
              className="font-display mt-4 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700"
            >
              Show sample riders
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left">
                <thead>
                  <tr style={{ background: TABLE_HEAD_BG }}>
                    {["Rider", "Base area", "Motorbike", "Deliveries", "Stars", "Owed", "Status", "Actions"].map((h) => (
                      <th
                        key={h}
                        className="font-display px-3 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/90 first:pl-5 last:pr-4 last:text-right"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const s = statsOf(r);
                    const meta = STATUS_META[r.status] ?? STATUS_META.applicant;
                    return (
                      <tr
                        key={r.id}
                        onClick={() => setViewId(r.id)}
                        className={cn("cursor-pointer border-b border-l-4 border-stone-100 last:border-b-0 hover:bg-stone-50/80", meta.row)}
                      >
                        <td className="px-3 py-3 pl-4">
                          <div className="flex items-center gap-3">
                            <RiderAvatar rider={r} className="size-10 rounded-xl text-sm" />
                            <div className="min-w-0">
                              <p className="font-display truncate text-sm font-bold text-stone-900">{r.name}{r.online && <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-px align-middle text-[10px] font-bold text-emerald-800"><span className="size-1.5 rounded-full bg-emerald-500" />Online</span>}</p>
                              <p className="font-body whitespace-nowrap text-[11px] text-stone-500">
                                <b className="font-display font-bold tracking-wide text-[#1f7a6c]">{r.code}</b> · {r.phone}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="font-body px-3 py-3 text-sm text-stone-700">{r.area}</td>
                        <td className="px-3 py-3">
                          <p className="font-display whitespace-nowrap text-sm font-bold text-stone-900">{r.bikePlate ?? "—"}</p>
                          {r.bikeModel && <p className="font-body text-[11px] text-stone-500">{r.bikeModel}</p>}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-display text-sm font-bold text-stone-900">{s.done}</p>
                          {s.active > 0 && <p className="font-body whitespace-nowrap text-[11px] text-sky-700">{s.active} on the go</p>}
                        </td>
                        <td className="font-body px-3 py-3 text-sm">
                          <Stars stats={s} />
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn("font-display whitespace-nowrap text-sm font-bold", s.owed > 0 ? "text-amber-700" : "text-stone-300")}>
                            {s.owed > 0 ? money(s.owed) : "—"}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn("font-display whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", meta.tone)}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={`tel:${r.phone.replace(/\s/g, "")}`}
                              className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600"
                              aria-label={`Call ${r.name}`}
                            >
                              <Phone className="size-3.5" />
                            </a>
                            <a
                              href={`https://wa.me/${waNumber(r.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-800"
                              aria-label={`WhatsApp ${r.name}`}
                            >
                              <MessageCircle className="size-3.5" />
                            </a>
                            <button
                              type="button"
                              disabled={r.status !== "active"}
                              onClick={() => setPrinting([r])}
                              className="font-display inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#1f7a6c] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1a685c] disabled:opacity-40"
                            >
                              <IdCard className="size-3.5" /> ID card
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewId(r.id)}
                              className="font-display inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:border-stone-300 hover:bg-stone-50"
                            >
                              <Eye className="size-3.5" /> View
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Phones */}
          <ul className="space-y-3 md:hidden">
            {visible.map((r) => {
              const s = statsOf(r);
              const meta = STATUS_META[r.status] ?? STATUS_META.applicant;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setViewId(r.id)}
                    className={cn("flex w-full items-center gap-3 rounded-2xl border border-l-4 border-stone-200 bg-white p-3 text-left shadow-sm", meta.row)}
                  >
                    <RiderAvatar rider={r} className="size-12 rounded-xl text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-sm font-bold text-stone-900">{r.name}{r.online && <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-px align-middle text-[10px] font-bold text-emerald-800"><span className="size-1.5 rounded-full bg-emerald-500" />Online</span>}</span>
                      <span className="font-body block text-[11px] text-stone-500">
                        {r.code} · {r.area}
                        {r.bikePlate ? ` · ${r.bikePlate}` : ""}
                      </span>
                      <span className="font-body block text-[11px] text-stone-500">
                        <Stars stats={s} /> · {s.done} delivered{s.owed > 0 ? ` · owed ${money(s.owed)}` : ""}
                      </span>
                    </span>
                    <span className={cn("font-display shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase", meta.tone)}>{meta.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {viewing && (
        <ProfileModal
          key={viewing.id}
          rider={viewing}
          stats={statsOf(viewing)}
          saving={savingId === viewing.id}
          onEdit={() => setEditing(viewing)}
          onPrint={() => setPrinting([viewing])}
          onDecision={(d) => void decide(viewing, d)}
          onSendLogin={() => void sendLogin(viewing)}
          onMomo={(d) => void decideMomo(viewing, d)}
          onPhoto={(d) => void decidePhoto(viewing, d)}
          onDownload={() => void downloadCard(viewing)}
          onAgreement={() => setAgreementFor(viewing)}
          onDelete={() => void removeRider(viewing)}
          onClose={() => setViewId(null)}
        />
      )}
      {editing && (
        <RiderFormModal
          key={editing === "new" ? "new" : editing.id}
          rider={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSubmit={submitForm}
        />
      )}
      {agreementFor && (
        <LetterPreview
          title={agreementFor === "blank" ? "Blank rider agreement" : agreementFor.name}
          build={() => buildRiderAgreement(agreementFor === "blank" ? undefined : agreementFor)}
          whatsapp={agreementFor === "blank" ? undefined : waNumber(agreementFor.phone)}
          message={
            agreementFor === "blank"
              ? undefined
              : `Hello ${agreementFor.name}, here is your Parcela rider agreement. Please read it. There is nothing to sign: you accept in the Parcela Rider app, and your guarantor sends us the I AGREE message on the last page.`
          }
          onClose={() => setAgreementFor(null)}
        />
      )}
      <RiderCardPrintSheet riders={printing} />
    </main>
  );
}
