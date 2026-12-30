"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  Bike,
  BookOpenText,
  Building2,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Pencil,
  Store,
  UserRound,
} from "lucide-react";
import { BrandMark } from "@/components/home/BrandMark";
import {
  checkPickupPoints,
  PickupPlacesCard,
  PickupPlacesEditor,
  pickupPointsOf,
  pickupSummary,
} from "@/components/platform/PickupPlaces";
import { useWebsiteCheck, WebsiteCheckField } from "@/components/platform/WebsiteCheck";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { DeveloperGuideModal } from "@/components/platform/DeveloperGuideModal";
import { BusinessContractCard, ContractPreview } from "@/components/platform/BusinessContract";
import { BusinessPaymentCard, PaymentSetupFields, payoutProblem, type PaymentSetup } from "@/components/platform/BusinessPaymentCard";
import { BusinessOrderConnection } from "@/components/platform/BusinessOrderConnection";
import {
  BUSINESS_STATUS_META,
  phoneKey,
  SETUP_LABEL,
  SETUP_TONE,
  setupProgress,
  setupTasks,
  wayFor,
} from "@/lib/business-setup";
import { buildSampleBusinesses, buildSampleOrders } from "@/lib/delivery-samples";
import {
  createBusinessApi,
  listBusinessesApi,
  listDeliveryOrdersApi,
  updateBusinessApi,
  type BusinessInput,
  type BusinessStatus,
  type DeliveryBusinessRow,
  type DeliveryOrderRow,
  type PickupPoint,
  type SetupType,
  type RiderCall,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import { WAYS_IN, wayInHref } from "@/lib/ways-in";
import { showConfirmDialog, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const STATUS_FILTERS: { id: BusinessStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "setting_up", label: "Setting up" },
  { id: "lead", label: "Leads" },
  { id: "paused", label: "Paused" },
];

const ROW_TONE: Record<BusinessStatus, string> = {
  lead: "border-l-stone-300",
  setting_up: "border-l-amber-400",
  live: "border-l-emerald-500",
  paused: "border-l-rose-400",
};

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("233")) return digits;
  if (digits.startsWith("0")) return `233${digits.slice(1)}`;
  return digits;
}

/** Logo(s) or icon for a setup type, as on the website's "Works with" row. */
function SetupMark({ type, size = "sm" }: { type: SetupType; size?: "sm" | "lg" }) {
  const way = wayFor(type);
  const Icon = way.icon;
  const multi = way.marks.length > 1;
  const box = size === "lg" ? (multi ? "h-10 w-[6.5rem]" : "size-10") : multi ? "h-7 w-[5rem]" : "size-7";
  return (
    <span className={cn("flex shrink-0 items-center justify-center gap-1 rounded-lg bg-white ring-1 ring-stone-200", box)}>
      {way.marks.length > 0 ? (
        way.marks.map((m) => {
          const wide = m === "WooCommerce";
          const cls = size === "lg" ? (wide ? "h-7 w-[4.5rem]" : "size-5") : wide ? "h-5 w-[3.25rem]" : "size-3.5";
          return <BrandMark key={m} name={m} className={cls} />;
        })
      ) : Icon ? (
        <Icon className={cn("text-[#1f7a6c]", size === "lg" ? "size-5" : "size-4")} />
      ) : null}
    </span>
  );
}

function SetupChip({ type }: { type: SetupType }) {
  return (
    <span className={cn("font-display inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-bold ring-1", SETUP_TONE[type])}>
      <SetupMark type={type} />
      {SETUP_LABEL[type]}
    </span>
  );
}

function ProgressBar({ type, checklist }: { type: SetupType; checklist: string[] }) {
  const p = setupProgress(type, checklist);
  return (
    <div className="min-w-[110px]">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-display font-bold text-stone-700">
          {p.done}/{p.total}
        </span>
        <span className="font-body text-stone-400">{p.percent}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div
          className={cn("h-full rounded-full", p.percent === 100 ? "bg-emerald-500" : p.percent >= 50 ? "bg-amber-400" : "bg-stone-400")}
          style={{ width: `${p.percent}%` }}
        />
      </div>
    </div>
  );
}

type BusinessPatch = {
  name?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  storeLink?: string;
  status?: BusinessStatus;
  checklist?: string[];
  notes?: string;
  area?: string;
  address?: string;
  pickupPoints?: PickupPoint[];
  riderCall?: RiderCall;
} & PaymentSetup;

const RIDER_CALL_OPTIONS: { id: RiderCall; title: string; text: string }[] = [
  {
    id: "at-pickup",
    title: "At the pickup point",
    text: "The business packs and brings it to Kaneshie. Riders are alerted when your team ticks Arrived. (Outside Accra: when it's packed.)",
  },
  { id: "packed", title: "When it's packed", text: "Riders collect from the business after it says the parcel is packed." },
  { id: "now", title: "Straight away", text: "Riders are alerted as soon as the order comes in. Orders from a website or store still wait until the business packs and sends them." },
];

/** When riders are alerted about this business's orders. Saves on tap. */
function RiderCallCard({ business, saving, onSave }: { business: DeliveryBusinessRow; saving: boolean; onSave: (patch: BusinessPatch) => void }) {
  const current = business.riderCall ?? "at-pickup";
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-stone-900">
        <Bike className="size-4 text-stone-400" /> When riders are called
      </h3>
      <div className="mt-3 space-y-2" role="radiogroup" aria-label="When riders are called">
        {RIDER_CALL_OPTIONS.map((o) => {
          const on = current === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={saving}
              onClick={() => !on && onSave({ riderCall: o.id })}
              className={cn(
                "flex w-full items-start gap-2.5 rounded-lg border p-3 text-left transition-colors disabled:opacity-60",
                on ? "border-emerald-600 bg-emerald-50" : "border-stone-200 hover:border-stone-300",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2",
                  on ? "border-emerald-600" : "border-stone-300",
                )}
              >
                {on && <span className="size-2 rounded-full bg-emerald-600" />}
              </span>
              <span className="min-w-0">
                <span className="font-display block text-sm font-bold text-stone-900">{o.title}</span>
                <span className="font-body block text-xs text-stone-600">{o.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Name, contact person, phone, email and website of a business, editable. */
function BusinessInfoCard({ business, saving, onSave }: { business: DeliveryBusinessRow; saving: boolean; onSave: (patch: BusinessPatch) => void }) {
  const pick = () => ({
    name: business.name,
    contactName: business.contactName ?? "",
    phone: business.phone,
    email: business.email ?? "",
    storeLink: business.storeLink ?? "",
  });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(pick);
  const field = "font-body h-10 w-full rounded-lg border border-stone-200 bg-stone-50 px-3 text-sm text-stone-900 outline-none focus:border-stone-400 focus:bg-white";
  const lbl = "font-display mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500";
  const rows: [keyof ReturnType<typeof pick>, string, string][] = [
    ["name", "Business name", "text"],
    ["contactName", "Contact person", "text"],
    ["phone", "Phone", "tel"],
    ["email", "Email", "email"],
    ["storeLink", "Website or shop link", "url"],
  ];

  async function save() {
    if (draft.name.trim().length < 2) {
      await showValidationAlert({ title: "Check the name", text: "Enter the business name." });
      return;
    }
    const before = pick();
    const patch: BusinessPatch = {};
    for (const [key] of rows) if (draft[key].trim() !== before[key]) patch[key] = draft[key].trim();
    if (Object.keys(patch).length) onSave(patch);
    setEditing(false);
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-stone-900">
          <Store className="size-4 text-stone-400" /> Business details
        </h3>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(pick());
              setEditing(true);
            }}
            className="font-display inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-50"
          >
            <Pencil className="size-3" /> Edit
          </button>
        )}
      </div>
      {editing ? (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {rows.map(([key, text, type]) => (
            <label key={key} className={key === "storeLink" ? "sm:col-span-2" : undefined}>
              <span className={lbl}>{text}</span>
              <input type={type} value={draft[key]} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))} className={field} />
            </label>
          ))}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setEditing(false)} className="font-display rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-bold text-stone-600">
              Cancel
            </button>
            <button type="button" disabled={saving} onClick={() => void save()} className="font-display rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60">
              Save
            </button>
          </div>
        </div>
      ) : (
        <dl className="font-body mt-2.5 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
          {rows.map(([key, text]) => (
            <div key={key} className={key === "storeLink" ? "sm:col-span-2" : undefined}>
              <dt className="text-[11px] text-stone-500">{text}</dt>
              <dd className="truncate font-semibold text-stone-800">{(business[key] as string | null) || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Checklist, pickup places, status and setup guide for one business. */
function BusinessDetails({
  business,
  orders,
  onSave,
  onReplace,
  sample,
  saving,
}: {
  business: DeliveryBusinessRow;
  orders: DeliveryOrderRow[];
  onSave: (patch: BusinessPatch) => void;
  onReplace: (row: DeliveryBusinessRow) => void;
  sample: boolean;
  saving: boolean;
}) {
  const tasks = setupTasks(business.setupType);
  const way = wayFor(business.setupType);
  const [notes, setNotes] = useState(business.notes ?? "");
  const [reading, setReading] = useState(false);
  const guideUrl = typeof window === "undefined" ? wayInHref(way.slug) : `${window.location.origin}${wayInHref(way.slug)}`;

  const toggleTask = (id: string) => {
    const next = business.checklist.includes(id)
      ? business.checklist.filter((t) => t !== id)
      : [...business.checklist, id];
    onSave({ checklist: next });
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr] [&>*]:min-w-0">
      <div className="space-y-3">
      <div className="rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-stone-900">Setup checklist</h3>
          <ProgressBar type={business.setupType} checklist={business.checklist} />
        </div>
        <ul className="mt-3 space-y-1">
          {tasks.map((task) => {
            const done = business.checklist.includes(task.id);
            return (
              <li key={task.id}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => toggleTask(task.id)}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-stone-50 disabled:opacity-60",
                    done && "bg-emerald-50/60",
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-stone-300" />
                  )}
                  <span className={cn("font-body flex-1 text-sm", done ? "text-stone-500 line-through" : "text-stone-800")}>
                    {task.label}
                  </span>
                  <span
                    className={cn(
                      "font-display shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                      task.who === "Business" ? "bg-sky-50 text-sky-800" : "bg-stone-100 text-stone-600",
                    )}
                  >
                    {task.who}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
        <PickupPlacesCard
          business={business}
          saving={saving}
          onSave={(points) => onSave({ pickupPoints: points, area: points[0]!.area, address: points[0]!.address ?? "" })}
        />
      </div>

      <div className="space-y-3">
        <BusinessInfoCard business={business} saving={saving} onSave={onSave} />
        <BusinessPaymentCard business={business} sample={sample} saving={saving} onSave={onSave} />
        <RiderCallCard business={business} saving={saving} onSave={onSave} />
        <BusinessContractCard onPreview={() => setReading(true)} />
        {reading && (
          <ContractPreview business={business} whatsapp={waNumber(business.phone)} onClose={() => setReading(false)} />
        )}
        <BusinessOrderConnection business={business} sample={sample} onChange={onReplace} />
        <div className={cn("rounded-xl p-4 ring-1", SETUP_TONE[business.setupType])}>
          <div className="flex items-center gap-2.5">
            <SetupMark type={business.setupType} size="lg" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold">{way.title}</p>
              <p className="font-body text-xs opacity-80">
                Setup: {way.setup} · Orders: {way.onOurSide.toLowerCase()}
              </p>
            </div>
          </div>
          <ol className="mt-3 space-y-1.5">
            {way.steps.map(([title, text], i) => (
              <li key={title} className="font-body flex gap-2 text-xs">
                <span className="font-display flex size-4 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold">
                  {i + 1}
                </span>
                <span>
                  <b className="font-semibold">{title}.</b> {text}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <a
              href={`https://wa.me/${waNumber(business.phone)}?text=${encodeURIComponent(
                `Hello ${business.contactName ?? business.name}, here's how Parcela delivery works with your setup: ${guideUrl}`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200"
            >
              <MessageCircle className="size-3" /> Send guide on WhatsApp
            </a>
            <a
              href={wayInHref(way.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-display inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 ring-1 ring-stone-200"
            >
              <ExternalLink className="size-3" /> Open guide
            </a>
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">Status</p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {(Object.keys(BUSINESS_STATUS_META) as BusinessStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                disabled={saving}
                onClick={() => onSave({ status: s })}
                className={cn(
                  "font-display rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-60",
                  business.status === s ? BUSINESS_STATUS_META[s].tone + " ring-2 ring-stone-900/10" : "bg-stone-50 text-stone-500 hover:bg-stone-100",
                )}
              >
                {BUSINESS_STATUS_META[s].label}
              </button>
            ))}
          </div>
          <label className="mt-3 block">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">Notes</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== (business.notes ?? "") && onSave({ notes })}
              rows={2}
              placeholder="Anything the team should know"
              className="font-body mt-1 w-full resize-y rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs outline-none focus:border-stone-400 focus:bg-white"
            />
          </label>
          <p className="font-body mt-2 text-[11px] text-stone-500">
            {orders.length} order{orders.length === 1 ? "" : "s"} booked with {business.phone}
            {business.storeLink ? ` · ${business.storeLink}` : ""}
            {business.liveAt ? ` · live since ${formatPlatformWhen(business.liveAt)}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

const EMPTY_FORM: BusinessInput = {
  name: "",
  contactName: "",
  phone: "",
  email: "",
  area: "",
  address: "",
  setupType: "whatsapp",
  storeLink: "",
  notes: "",
  paymentMode: "fee-only",
};

/** Onboard a business: details, then pick how they sell (one of the "Works with" setups). */
function AddBusinessModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (input: BusinessInput) => Promise<void>;
}) {
  const [form, setForm] = useState<BusinessInput>(EMPTY_FORM);
  const [points, setPoints] = useState<PickupPoint[]>([{ area: "", address: "" }]);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof BusinessInput>(key: K, value: BusinessInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const field =
    "font-body w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)] focus:bg-white";
  const label = "font-display mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500";
  const way = wayFor(form.setupType);
  const website = useWebsiteCheck();
  const hasWebsite = form.setupType === "your-website" || form.setupType === "shopify-woocommerce";
  const linkHint: Partial<Record<SetupType, string>> = {
    "your-website": "Website address",
    "shopify-woocommerce": "Store address (e.g. name.myshopify.com)",
    instagram: "Instagram handle",
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2 || !/^[+0-9 ]{9,16}$/.test(form.phone.trim())) {
      await showValidationAlert({ title: "Add the basics", text: "Business name and a phone number like 024 123 4567 are required." });
      return;
    }
    const pickup = checkPickupPoints(points);
    if (pickup.problem) {
      await showValidationAlert({ title: "Check the pickup places", text: pickup.problem });
      return;
    }
    const payout = payoutProblem(form);
    if (payout) {
      await showValidationAlert({ title: "Check the payout details", text: payout });
      return;
    }
    const link = form.storeLink?.trim();
    if (hasWebsite && link) {
      setSaving(true);
      const checked = await website.check(link);
      setSaving(false);
      if (
        checked &&
        checked.result !== "active" &&
        !(await showConfirmDialog({
          title: checked.result === "down" ? "This website isn't working" : "Check this website first",
          text: `${checked.message} Add the business anyway?`,
          confirmText: "Add anyway",
          cancelText: "Go back",
          icon: "warning",
        }))
      ) {
        return;
      }
    }
    setSaving(true);
    try {
      const main = pickup.points[0]!;
      const clean = Object.fromEntries(
        Object.entries({ ...form, area: main.area, address: main.address, pickupPoints: pickup.points }).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? undefined : v]),
      ) as BusinessInput;
      await onCreate(clean);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow="Onboard"
      title="Add a business"
      subtitle="Set them up to send delivery orders to Parcela."
      maxWidthClass="max-w-3xl"
      leading={
        <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
          <Store className="size-5" />
        </span>
      }
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="font-display rounded-xl border border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-700">
            Cancel
          </button>
          <button
            type="submit"
            form="add-business"
            disabled={saving}
            className="font-display inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            style={{ background: "var(--platform-header-gradient)" }}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Add business
          </button>
        </div>
      }
    >
      <form id="add-business" onSubmit={(e) => void submit(e)} className="space-y-5">
        <fieldset>
          <legend className={label}>How do they sell?</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {WAYS_IN.map((w) => {
              const active = form.setupType === w.slug;
              return (
                <button
                  key={w.slug}
                  type="button"
                  onClick={() => set("setupType", w.slug as SetupType)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white hover:border-stone-300",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <SetupMark type={w.slug as SetupType} />
                    <span className="font-display text-sm font-bold">{SETUP_LABEL[w.slug as SetupType]}</span>
                  </span>
                  <span className={cn("font-body mt-1.5 block text-[11px] leading-snug", active ? "text-white/70" : "text-stone-500")}>
                    {w.goodFor}
                  </span>
                  <span className={cn("font-body mt-1 block text-[10px] font-semibold", active ? "text-[#88e07b]" : "text-[#1f7a6c]")}>
                    Setup: {w.setup}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="rounded-xl bg-stone-50 p-3">
          <p className="font-display text-[11px] font-bold uppercase tracking-wide text-stone-500">
            What setting up {SETUP_LABEL[form.setupType]} involves
          </p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {setupTasks(form.setupType).map((t) => (
              <li key={t.id} className="font-body flex items-start gap-1.5 text-xs text-stone-700">
                <Circle className="mt-0.5 size-3 shrink-0 text-stone-300" />
                <span>
                  {t.label}
                  {t.who === "Business" && <span className="text-sky-700"> (business)</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="font-body mt-2 text-[11px] text-stone-500">{way.intro}</p>
        </div>

        <fieldset>
          <legend className={label}>How do their customers pay?</legend>
          <PaymentSetupFields value={form} onChange={(p) => setForm((f) => ({ ...f, ...p }))} fieldClass={field} labelClass={label} />
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={label}>Business name *</span>
            <input className={field} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Ama's Boutique" />
          </label>
          <label>
            <span className={label}>Contact person</span>
            <input className={field} value={form.contactName} onChange={(e) => set("contactName", e.target.value)} />
          </label>
          <label>
            <span className={label}>Phone *</span>
            <input className={field} value={form.phone} onChange={(e) => set("phone", e.target.value)} type="tel" placeholder="024 123 4567" />
          </label>
          <label>
            <span className={label}>Email</span>
            <input className={field} value={form.email} onChange={(e) => set("email", e.target.value)} type="email" />
          </label>
          <div className="sm:col-span-2">
            <span className={label}>Pickup places *</span>
            <p className="font-body mb-2 text-xs text-stone-500">
              Choose the city, then the town. Not on the list? Type it. Add every branch riders can
              collect from.
            </p>
            <PickupPlacesEditor points={points} onChange={setPoints} />
          </div>
          {linkHint[form.setupType] && (
            <div className="sm:col-span-2">
              <span className={label}>{linkHint[form.setupType]}</span>
              {hasWebsite ? (
                <WebsiteCheckField
                  value={form.storeLink ?? ""}
                  onChange={(v) => set("storeLink", v)}
                  website={website}
                  fieldClass={field}
                />
              ) : (
                <input
                  className={field}
                  value={form.storeLink}
                  onChange={(e) => set("storeLink", e.target.value)}
                  aria-label={linkHint[form.setupType]}
                />
              )}
            </div>
          )}
          <label className="sm:col-span-2">
            <span className={label}>Notes</span>
            <textarea className={cn(field, "resize-y")} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </label>
        </div>
      </form>
    </PlatformModalShell>
  );
}

/**
 * Businesses using Parcela delivery: who they are, how they send us orders
 * (the five "Works with" setups) and how far their setup has got.
 */
export function PlatformBusinessesView() {
  const [liveRows, setLiveRows] = useState<DeliveryBusinessRow[]>([]);
  const [sampleRows, setSampleRows] = useState<DeliveryBusinessRow[] | null>(null);
  const [orders, setOrders] = useState<DeliveryOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** The general guide for any developer. */
  const [guideOpen, setGuideOpen] = useState(false);
  const [contractFor, setContractFor] = useState<DeliveryBusinessRow | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const sample = sampleRows !== null;
  const rows = sampleRows ?? liveRows;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, orderList] = await Promise.all([listBusinessesApi(), listDeliveryOrdersApi()]);
      setLiveRows(list);
      setOrders(orderList);
      setError(null);
      if (list.length === 0 && process.env.NODE_ENV === "development") {
        setSampleRows((prev) => prev ?? buildSampleBusinesses());
        if (orderList.length === 0) setOrders(buildSampleOrders());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load businesses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const ordersByPhone = useMemo(() => {
    const map = new Map<string, DeliveryOrderRow[]>();
    for (const o of orders) {
      const key = phoneKey(o.businessPhone);
      map.set(key, [...(map.get(key) ?? []), o]);
    }
    return map;
  }, [orders]);
  const ordersFor = (b: DeliveryBusinessRow) => ordersByPhone.get(phoneKey(b.phone)) ?? [];

  const counts = useMemo(
    () => ({
      live: rows.filter((b) => b.status === "live").length,
      setting_up: rows.filter((b) => b.status === "setting_up").length,
      lead: rows.filter((b) => b.status === "lead").length,
      orders30: orders.filter(
        (o) =>
          Date.now() - new Date(o.createdAt).getTime() < 30 * 86_400_000 &&
          rows.some((b) => phoneKey(b.phone) === phoneKey(o.businessPhone)),
      ).length,
    }),
    [rows, orders],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (b) =>
        (filter === "all" || b.status === filter) &&
        (!q || [b.name, b.contactName, b.phone, ...pickupPointsOf(b).flatMap((p) => [p.area, p.address]), SETUP_LABEL[b.setupType]].join(" ").toLowerCase().includes(q)),
    );
  }, [rows, filter, query]);

  function replace(updated: DeliveryBusinessRow) {
    const swap = (list: DeliveryBusinessRow[]) => list.map((b) => (b.id === updated.id ? updated : b));
    if (sample) setSampleRows((prev) => swap(prev ?? []));
    else setLiveRows(swap);
  }

  async function save(b: DeliveryBusinessRow, patch: BusinessPatch) {
    if (sample) {
      replace({
        ...b,
        ...patch,
        liveAt: patch.status === "live" && b.status !== "live" ? new Date().toISOString() : b.liveAt,
      });
      return;
    }
    setSavingId(b.id);
    try {
      replace(await updateBusinessApi(b.id, patch));
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSavingId(null);
    }
  }

  async function create(input: BusinessInput) {
    if (sample) {
      const now = new Date().toISOString();
      const row: DeliveryBusinessRow = {
        id: `s-${Date.now()}`,
        name: input.name,
        contactName: input.contactName ?? null,
        phone: input.phone,
        email: input.email ?? null,
        area: input.area,
        address: input.address ?? null,
        pickupPoints: input.pickupPoints,
        setupType: input.setupType,
        status: "setting_up",
        checklist: [],
        storeLink: input.storeLink ?? null,
        notes: input.notes ?? null,
        paymentMode: input.paymentMode ?? "fee-only",
        payoutMethod: input.payoutMethod ?? null,
        payoutNetwork: input.payoutNetwork ?? null,
        payoutBankName: input.payoutBankName ?? null,
        payoutNumber: input.payoutNumber ?? null,
        payoutName: input.payoutName ?? null,
        liveAt: null,
        hasOrderKey: true,
        orderKeyHint: Date.now().toString(36).slice(-4),
        orderKeyCreatedAt: now,
        bookingSlug: input.name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        lastOrderAt: null,
        createdAt: now,
        updatedAt: now,
      };
      setSampleRows((prev) => [row, ...(prev ?? [])]);
      setAdding(false);
      setExpanded(row.id);
      return;
    }
    try {
      const row = await createBusinessApi(input);
      setLiveRows((prev) => [row, ...prev]);
      setAdding(false);
      setExpanded(row.id);
      const read = await showConfirmDialog({
        title: "Business added",
        text: `${row.name}'s contract is ready. Read it now, or open it later from their details.`,
        confirmText: "Read contract",
        cancelText: "Later",
      });
      if (read) setContractFor(row);
    } catch (err) {
      await showValidationAlert({ title: "Could not add", text: err instanceof Error ? err.message : "Try again." });
    }
  }

  return (
    <main className="operator-portal-main space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">Delivery</p>
          <h1 className="font-display mt-1 hidden text-2xl font-bold tracking-tight text-stone-900 md:block">Businesses</h1>
          <p className="font-body mt-1.5 hidden max-w-2xl text-sm text-stone-600 md:block">
            Businesses that send us delivery orders. Each one is set up for how they sell, the same five ways
            shown on the website.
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
            onClick={() => setGuideOpen(true)}
            className="font-display inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-bold text-stone-700"
          >
            <BookOpenText className="size-4" /> Developer guide
          </button>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="font-display inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
            style={{ background: "var(--platform-header-gradient)" }}
          >
            <Plus className="size-4" />
            Add business
          </button>
        </div>
      </div>

      {sample && (
        <div className="flex flex-col gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="font-body flex-1 text-xs text-violet-900">
            <b className="font-semibold">Sample businesses.</b> Made-up data to preview this page. Nothing is saved.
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
          { label: "Live", value: counts.live, icon: Rocket, tone: "text-emerald-700" },
          { label: "Setting up", value: counts.setting_up, icon: Building2, tone: "text-amber-700" },
          { label: "Leads", value: counts.lead, icon: UserRound, tone: "text-stone-700" },
          { label: "Their orders, 30 days", value: counts.orders30, icon: Store, tone: "text-[#1f7a6c]" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
            <p className="font-body flex items-center gap-1.5 text-xs text-stone-500">
              <Icon className="size-3.5" /> {label}
            </p>
            <p className={cn("font-display mt-0.5 text-xl font-bold sm:mt-1 sm:text-2xl", tone)}>{value}</p>
          </div>
        ))}
      </div>

      {/* Setup types at a glance */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {WAYS_IN.map((w) => {
          const type = w.slug as SetupType;
          const n = rows.filter((b) => b.setupType === type).length;
          return (
            <div key={w.slug} className={cn("flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 ring-1", SETUP_TONE[type])}>
              <SetupMark type={type} />
              <span className="font-display text-xs font-bold">{SETUP_LABEL[type]}</span>
              <span className="font-display rounded-md bg-white px-1.5 text-xs font-bold">{n}</span>
            </div>
          );
        })}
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
            placeholder="Search business, phone, area…"
            className="font-body w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)]"
          />
        </label>
      </div>

      {error && !sample ? (
        <p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : loading && rows.length === 0 ? (
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading businesses…
        </p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <Store className="mx-auto size-8 text-stone-300" />
          <p className="font-display mt-3 text-sm font-bold text-stone-700">
            {rows.length === 0 ? "No businesses yet" : "Nothing here"}
          </p>
          <p className="font-body mt-1 text-xs text-stone-500">
            {rows.length === 0 ? "Add the first business you're onboarding." : "Try another filter or search."}
          </p>
          {rows.length === 0 && (
            <button
              type="button"
              onClick={() => setSampleRows(buildSampleBusinesses())}
              className="font-display mt-4 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700"
            >
              Show sample businesses
            </button>
          )}
        </div>
      ) : (
        <>
        {/* Phones: one card per business; tap to open its setup. */}
        <ul className="space-y-2.5 md:hidden">
          {visible.map((b) => {
            const isOpen = expanded === b.id;
            const progress = setupProgress(b.setupType, b.checklist);
            return (
              <li key={b.id} className={cn("overflow-hidden rounded-2xl border border-l-4 border-stone-200 bg-white shadow-sm", ROW_TONE[b.status])}>
                <button type="button" onClick={() => setExpanded(isOpen ? null : b.id)} className="block w-full px-3.5 pb-3 pt-3 text-left">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="font-display block truncate text-[15px] font-bold text-stone-900">{b.name}</span>
                      <span className="font-body block truncate text-xs text-stone-500">
                        {b.contactName ? `${b.contactName} · ` : ""}
                        {pickupSummary(b)}
                      </span>
                    </span>
                    <span className={cn("font-display shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", BUSINESS_STATUS_META[b.status].tone)}>
                      {BUSINESS_STATUS_META[b.status].label}
                    </span>
                  </span>
                  <span className="mt-2.5 flex items-center justify-between gap-3">
                    <SetupChip type={b.setupType} />
                    <span className="font-body shrink-0 text-xs text-stone-500">
                      <b className="font-display text-stone-900">{ordersFor(b).length}</b> orders
                    </span>
                  </span>
                  <span className="mt-2.5 block">
                    <span className="font-body flex justify-between text-[11px] text-stone-500">
                      <span>Setup</span>
                      <span>{progress.percent}%</span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <span
                        className={cn("block h-full rounded-full", progress.percent >= 100 ? "bg-emerald-500" : "bg-amber-400")}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </span>
                  </span>
                </button>
                <div className="flex items-center gap-2 border-t border-stone-100 px-3.5 py-2.5">
                  <a
                    href={`tel:${b.phone.replace(/\s/g, "")}`}
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-600"
                    aria-label={`Call ${b.name}`}
                  >
                    <Phone className="size-4" />
                  </a>
                  <a
                    href={`https://wa.me/${waNumber(b.phone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800"
                    aria-label={`WhatsApp ${b.name}`}
                  >
                    <MessageCircle className="size-4" />
                  </a>
                  {b.status !== "live" && progress.percent >= 75 ? (
                    <button
                      type="button"
                      disabled={savingId === b.id}
                      onClick={() => void save(b, { status: "live" })}
                      className="font-display inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-sm font-bold text-white"
                    >
                      <Rocket className="size-4" /> Go live
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : b.id)}
                      className="font-display inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-900 text-sm font-bold text-white"
                    >
                      {b.status === "live" ? "Manage" : "Continue setup"}
                      <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
                    </button>
                  )}
                </div>
                {isOpen && (
                  <div className="border-t border-stone-100 bg-stone-50/60 p-3">
                    <BusinessDetails
                      key={b.id}
                      business={b}
                      orders={ordersFor(b)}
                      saving={savingId === b.id}
                      sample={sample}
                      onReplace={replace}
                      onSave={(patch) => void save(b, patch)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm md:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50">
                  {["Business", "Sells through", "Area", "Status", "Setup", "Orders", ""].map((h, i) => (
                    <th key={i} className="font-display px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500 first:pl-4">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((b) => {
                  const isOpen = expanded === b.id;
                  const bOrders = ordersFor(b);
                  const progress = setupProgress(b.setupType, b.checklist);
                  return (
                    <Fragment key={b.id}>
                      <tr
                        onClick={() => setExpanded(isOpen ? null : b.id)}
                        className={cn("cursor-pointer border-b border-l-4 border-stone-100 hover:bg-stone-50/80", ROW_TONE[b.status], isOpen && "bg-stone-50/80")}
                      >
                        <td className="px-3 py-3 pl-4">
                          <p className="font-display text-sm font-bold text-stone-900">{b.name}</p>
                          <p className="font-body text-[11px] text-stone-500">
                            {b.contactName ? `${b.contactName} · ` : ""}
                            {b.phone}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <SetupChip type={b.setupType} />
                        </td>
                        <td className="font-body px-3 py-3 text-sm text-stone-700">{pickupSummary(b)}</td>
                        <td className="px-3 py-3">
                          <span className={cn("font-display whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", BUSINESS_STATUS_META[b.status].tone)}>
                            {BUSINESS_STATUS_META[b.status].label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <ProgressBar type={b.setupType} checklist={b.checklist} />
                        </td>
                        <td className="font-display px-3 py-3 text-sm font-bold text-stone-900">{bOrders.length}</td>
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={`tel:${b.phone.replace(/\s/g, "")}`}
                              className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600"
                              aria-label={`Call ${b.name}`}
                            >
                              <Phone className="size-3.5" />
                            </a>
                            <a
                              href={`https://wa.me/${waNumber(b.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-800"
                              aria-label={`WhatsApp ${b.name}`}
                            >
                              <MessageCircle className="size-3.5" />
                            </a>
                            {b.status !== "live" && progress.percent >= 75 ? (
                              <button
                                type="button"
                                disabled={savingId === b.id}
                                onClick={() => void save(b, { status: "live" })}
                                className="font-display inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                              >
                                <Rocket className="size-3" /> Go live
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setExpanded(isOpen ? null : b.id)}
                                className="font-display inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                              >
                                {b.status === "live" ? "Manage" : "Continue setup"}
                                <ChevronDown className={cn("size-3 transition-transform", isOpen && "rotate-180")} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className={cn("border-b border-l-4 border-stone-200 bg-stone-50/60", ROW_TONE[b.status])}>
                          <td colSpan={7} className="px-4 pb-5 pt-2">
                            <BusinessDetails
                              key={b.id}
                              business={b}
                              orders={bOrders}
                              saving={savingId === b.id}
                              sample={sample}
                              onReplace={replace}
                              onSave={(patch) => void save(b, patch)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {contractFor && (
        <ContractPreview business={contractFor} whatsapp={waNumber(contractFor.phone)} onClose={() => setContractFor(null)} />
      )}
      {guideOpen && <DeveloperGuideModal onClose={() => setGuideOpen(false)} />}
      {adding && <AddBusinessModal onClose={() => setAdding(false)} onCreate={create} />}
    </main>
  );
}
