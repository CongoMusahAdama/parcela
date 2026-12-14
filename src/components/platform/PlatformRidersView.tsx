"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bike,
  Camera,
  Eye,
  Fuel,
  IdCard,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { AREAS } from "@/components/home/PricingSection";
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
  type RiderInput,
  type RiderStatus,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { resizePhoto } from "@/lib/rider-card";
import { showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const TABLE_HEAD_BG = "linear-gradient(135deg, #12324a 0%, #1b4d66 55%, #1f7a6c 100%)";

const STATUS_FILTERS: { id: RiderStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "suspended", label: "Suspended" },
];

const STATUS_META: Record<RiderStatus, { label: string; tone: string; row: string }> = {
  active: { label: "Active", tone: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200", row: "border-l-emerald-500" },
  suspended: { label: "Suspended", tone: "bg-rose-50 text-rose-700 ring-1 ring-rose-200", row: "border-l-rose-400" },
};

const money = (n: number) => `GH₵ ${Number.isInteger(n) ? n : n.toFixed(2)}`;
const phoneKey = (p: string) => p.replace(/\D/g, "").replace(/^233/, "0");
const waNumber = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.startsWith("0") ? `233${d.slice(1)}` : d;
};

type RiderStats = { done: number; active: number; week: number; owed: number; earned: number; recent: DeliveryOrderRow[] };
const EMPTY_STATS: RiderStats = { done: 0, active: 0, week: 0, owed: 0, earned: 0, recent: [] };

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
  return s;
}

// ── Add / edit form ─────────────────────────────────────────────────────────

type FormState = Required<Omit<RiderInput, "photo">> & { photo: string };

function toForm(r?: DeliveryRiderRow): FormState {
  return {
    name: r?.name ?? "",
    phone: r?.phone ?? "",
    area: r?.area ?? AREAS[0]!.name,
    ghanaCard: r?.ghanaCard ?? "",
    bikePlate: r?.bikePlate ?? "",
    bikeModel: r?.bikeModel ?? "",
    emergencyName: r?.emergencyName ?? "",
    emergencyPhone: r?.emergencyPhone ?? "",
    photo: r?.photo ?? "",
    notes: r?.notes ?? "",
  };
}

function RiderFormModal({
  rider,
  onClose,
  onSubmit,
}: {
  rider?: DeliveryRiderRow;
  onClose: () => void;
  onSubmit: (input: FormState) => Promise<void>;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(rider));
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const field =
    "font-body w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)] focus:bg-white";
  const label = "font-display mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500";
  const PHONE = /^[+0-9 ]{9,16}$/;

  async function pickPhoto(file?: File) {
    if (!file) return;
    try {
      set("photo", await resizePhoto(file));
    } catch (err) {
      await showValidationAlert({ title: "Photo not added", text: err instanceof Error ? err.message : "Try another photo." });
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2 || !PHONE.test(form.phone.trim())) {
      await showValidationAlert({ title: "Add the basics", text: "The rider's name and a phone number like 024 123 4567 are required." });
      return;
    }
    if (form.emergencyPhone.trim() && !PHONE.test(form.emergencyPhone.trim())) {
      await showValidationAlert({ title: "Check the emergency number", text: "Use a phone number like 024 123 4567." });
      return;
    }
    setSaving(true);
    try {
      await onSubmit(form);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={rider ? `Rider ${rider.code}` : "Riders"}
      title={rider ? `Edit ${rider.name}` : "Add a rider"}
      subtitle={rider ? "Update the profile. Reprint the ID card if the photo or bike changes." : "A short profile. The ID card is made automatically."}
      maxWidthClass="max-w-2xl"
      leading={
        <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
          <Bike className="size-5" />
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="font-display rounded-xl border border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-700">
            Cancel
          </button>
          <button
            type="submit"
            form="rider-form"
            disabled={saving}
            className="font-display inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            style={{ background: "var(--platform-header-gradient)" }}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : rider ? <Pencil className="size-4" /> : <Plus className="size-4" />}
            {rider ? "Save changes" : "Add rider"}
          </button>
        </div>
      }
    >
      <form id="rider-form" onSubmit={(e) => void submit(e)} className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <RiderAvatar rider={{ name: form.name || "?", photo: form.photo || null }} className="size-24 rounded-2xl text-2xl ring-1 ring-stone-200" />
          <div className="space-y-2">
            <p className="font-body text-xs text-stone-600">A clear face photo for the ID card, like a passport photo.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="font-display inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:border-stone-300"
              >
                <Camera className="size-3.5" /> {form.photo ? "Change photo" : "Add photo"}
              </button>
              {form.photo && (
                <button
                  type="button"
                  onClick={() => set("photo", "")}
                  className="font-display inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-500 hover:border-stone-300"
                >
                  <Trash2 className="size-3.5" /> Remove
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={(e) => {
                void pickPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={label}>Full name *</span>
            <input className={field} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="As on the Ghana Card" />
          </label>
          <label>
            <span className={label}>Phone *</span>
            <input className={field} value={form.phone} onChange={(e) => set("phone", e.target.value)} type="tel" placeholder="024 123 4567" />
          </label>
          <label>
            <span className={label}>Base area *</span>
            <select className={field} value={form.area} onChange={(e) => set("area", e.target.value)}>
              {AREAS.map((a) => (
                <option key={a.name}>{a.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Ghana Card number</span>
            <input className={field} value={form.ghanaCard} onChange={(e) => set("ghanaCard", e.target.value)} placeholder="GHA-000000000-0" />
          </label>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <p className="font-display flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">
            <Fuel className="size-3.5" /> Their motorbike
          </p>
          <p className="font-body mt-0.5 text-[11px] text-stone-500">
            Riders use their own motorbike and fuel. Parcela sends them deliveries and pays their share of each one.
          </p>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <label>
              <span className={label}>Number plate</span>
              <input className={field} value={form.bikePlate} onChange={(e) => set("bikePlate", e.target.value)} placeholder="WR 1234-23" />
            </label>
            <label>
              <span className={label}>Make / model</span>
              <input className={field} value={form.bikeModel} onChange={(e) => set("bikeModel", e.target.value)} placeholder="e.g. Honda Ace 125" />
            </label>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={label}>Emergency contact</span>
            <input className={field} value={form.emergencyName} onChange={(e) => set("emergencyName", e.target.value)} placeholder="Name" />
          </label>
          <label>
            <span className={label}>Emergency phone</span>
            <input className={field} value={form.emergencyPhone} onChange={(e) => set("emergencyPhone", e.target.value)} type="tel" placeholder="024 123 4567" />
          </label>
          <label className="sm:col-span-2">
            <span className={label}>Notes</span>
            <textarea className={cn(field, "resize-y")} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </label>
        </div>
      </form>
    </PlatformModalShell>
  );
}

// ── Profile + ID card ───────────────────────────────────────────────────────

function ProfileModal({
  rider,
  stats,
  saving,
  onEdit,
  onPrint,
  onStatus,
  onClose,
}: {
  rider: DeliveryRiderRow;
  stats: RiderStats;
  saving: boolean;
  onEdit: () => void;
  onPrint: () => void;
  onStatus: (status: RiderStatus) => void;
  onClose: () => void;
}) {
  const meta = STATUS_META[rider.status];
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
            <button
              type="button"
              disabled={saving}
              onClick={() => onStatus(rider.status === "active" ? "suspended" : "active")}
              className={cn(
                "font-display inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-60",
                rider.status === "active" ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50",
              )}
            >
              {rider.status === "active" ? <ShieldAlert className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
              {rider.status === "active" ? "Suspend" : "Make active"}
            </button>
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
          </div>
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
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
  const [printing, setPrinting] = useState<DeliveryRiderRow[]>([]);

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
  function payload(form: FormState, forUpdate: boolean): RiderInput {
    const out: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(form)) {
      const t = v.trim();
      out[k] = t === "" ? (forUpdate ? "" : undefined) : t;
    }
    return out as RiderInput;
  }

  async function submitForm(form: FormState) {
    const target = editing;
    if (!target) return;
    const isNew = target === "new";
    if (sample) {
      const now = new Date().toISOString();
      const fields = {
        ...form,
        ghanaCard: form.ghanaCard || null,
        bikePlate: form.bikePlate.toUpperCase() || null,
        bikeModel: form.bikeModel || null,
        emergencyName: form.emergencyName || null,
        emergencyPhone: form.emergencyPhone || null,
        photo: form.photo || null,
        notes: form.notes || null,
      };
      if (isNew) {
        const row: DeliveryRiderRow = {
          ...fields,
          id: `s-${Date.now()}`,
          code: `PR-${String(rows.length + 1).padStart(4, "0")}`,
          status: "active",
          createdAt: now,
          updatedAt: now,
        };
        setSampleRows((prev) => [row, ...(prev ?? [])]);
        setViewId(row.id);
      } else {
        replace({ ...target, ...fields, updatedAt: now });
      }
      setEditing(null);
      return;
    }
    try {
      if (isNew) {
        const row = await createRiderApi(payload(form, false));
        setLiveRows((prev) => [row, ...prev]);
        setEditing(null);
        setViewId(row.id);
        await showSuccessAlert({ title: `${row.name} added`, text: `Rider ID ${row.code}. Their ID card is ready to print.` });
      } else {
        replace(await updateRiderApi(target.id, payload(form, true)));
        setEditing(null);
      }
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    }
  }

  async function setStatus(r: DeliveryRiderRow, status: RiderStatus) {
    if (sample) {
      replace({ ...r, status });
      return;
    }
    setSavingId(r.id);
    try {
      replace(await updateRiderApi(r.id, { status }));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  const activeRows = rows.filter((r) => r.status === "active");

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
        <div className="flex gap-2">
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
                    {["Rider", "Base area", "Motorbike", "Deliveries", "Owed", "Status", "Actions"].map((h) => (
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
                    const meta = STATUS_META[r.status];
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
                              <p className="font-display truncate text-sm font-bold text-stone-900">{r.name}</p>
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
              const meta = STATUS_META[r.status];
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setViewId(r.id)}
                    className={cn("flex w-full items-center gap-3 rounded-2xl border border-l-4 border-stone-200 bg-white p-3 text-left shadow-sm", meta.row)}
                  >
                    <RiderAvatar rider={r} className="size-12 rounded-xl text-sm" />
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-sm font-bold text-stone-900">{r.name}</span>
                      <span className="font-body block text-[11px] text-stone-500">
                        {r.code} · {r.area}
                        {r.bikePlate ? ` · ${r.bikePlate}` : ""}
                      </span>
                      <span className="font-body block text-[11px] text-stone-500">
                        {s.done} delivered{s.owed > 0 ? ` · owed ${money(s.owed)}` : ""}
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
          rider={viewing}
          stats={statsOf(viewing)}
          saving={savingId === viewing.id}
          onEdit={() => setEditing(viewing)}
          onPrint={() => setPrinting([viewing])}
          onStatus={(st) => void setStatus(viewing, st)}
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
      <RiderCardPrintSheet riders={printing} />
    </main>
  );
}
