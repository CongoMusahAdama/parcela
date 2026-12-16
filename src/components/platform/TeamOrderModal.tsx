"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageCircle, MessageSquareText, Phone, PlusCircle, Store } from "lucide-react";
import { SIZES, type SizeId } from "@/components/home/PricingSection";
import { PlaceFields, pickupPointsOf, pickupSummary } from "@/components/platform/PickupPlaces";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import {
  createTeamOrderApi,
  listBusinessesApi,
  type DeliveryBusinessRow,
  type TeamOrderChannel,
} from "@/lib/platform-api";
import { cleanPlace } from "@/lib/city-places";
import { buildSampleBusinesses } from "@/lib/delivery-samples";
import { showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

const CHANNELS: { id: TeamOrderChannel; label: string; icon: typeof Phone }[] = [
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { id: "sms", label: "SMS alert", icon: MessageSquareText },
  { id: "phone", label: "Phone call", icon: Phone },
  { id: "walk-in", label: "Walk-in", icon: Store },
];

const PHONE = /^[+0-9 ]{9,16}$/;
const OTHER = "__other";

const field =
  "font-body h-11 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)] focus:bg-white";
const label = "font-display mb-1 block text-[11px] font-bold uppercase tracking-wide text-stone-500";

/**
 * The team types in an order that came by WhatsApp, an SMS alert or a call.
 * Picking the business fills in the pickup details from its profile.
 */
export function TeamOrderModal({
  presetBusinessId,
  sample,
  onClose,
  onCreated,
}: {
  presetBusinessId?: string | null;
  sample: boolean;
  onClose: () => void;
  onCreated: (orderId: string) => void;
}) {
  const [businesses, setBusinesses] = useState<DeliveryBusinessRow[]>([]);
  const [businessId, setBusinessId] = useState<string>(presetBusinessId ?? "");
  const [channel, setChannel] = useState<TeamOrderChannel>("whatsapp");
  const [pickupIndex, setPickupIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    businessName: "",
    businessPhone: "",
    pickupArea: "",
    pickupAddress: "",
    orderNumber: "",
    customerName: "",
    customerPhone: "",
    dropoffArea: "",
    dropoffAddress: "",
    item: "",
    size: "small" as SizeId,
    notes: "",
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    let alive = true;
    void listBusinessesApi()
      .then((list) => {
        if (!alive) return;
        // Preview data on localhost when there are no real businesses yet.
        const usable = list.length === 0 && process.env.NODE_ENV === "development" ? buildSampleBusinesses() : list;
        setBusinesses(usable.filter((b) => b.status !== "lead"));
      })
      .catch(() => alive && setBusinesses(sample ? buildSampleBusinesses() : []));
    return () => {
      alive = false;
    };
  }, [sample]);

  const business = useMemo(() => businesses.find((b) => b.id === businessId) ?? null, [businesses, businessId]);
  const places = business ? pickupPointsOf(business) : [];
  // With several places the team must say which one; with one there is nothing to ask.
  const placeIndex = places.length === 1 ? 0 : pickupIndex;
  const place = placeIndex === null ? null : (places[placeIndex] ?? null);

  // The channel the business normally uses.
  useEffect(() => {
    if (business?.setupType === "sms-alerts") setChannel("sms");
    else if (business?.setupType === "whatsapp") setChannel("whatsapp");
  }, [business?.setupType]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const pickup = business
      ? {
          businessName: business.name,
          businessPhone: business.phone,
          pickupArea: place?.area ?? "",
          pickupAddress: place?.address || place?.area || "",
        }
      : {
          businessName: form.businessName.trim(),
          businessPhone: form.businessPhone.trim(),
          pickupArea: cleanPlace(form.pickupArea),
          pickupAddress: form.pickupAddress.trim() || cleanPlace(form.pickupArea),
        };
    const dropoffArea = cleanPlace(form.dropoffArea);
    const problem = !businessId
      ? "Choose the business, or pick “Not listed”."
      : business && !place
        ? "Choose which pickup place the rider should go to."
      : !pickup.businessName || !PHONE.test(pickup.businessPhone) || !pickup.pickupArea
        ? "Add the business name, phone and pickup area."
        : form.customerName.trim().length < 2
          ? "Add the customer's name."
          : !PHONE.test(form.customerPhone.trim())
            ? "Add the customer's phone number, so they get the tracking SMS."
            : dropoffArea.length < 2 || form.dropoffAddress.trim().length < 2
              ? "Add where it goes: the area and the address or landmark."
              : form.item.trim().length < 2
                ? "Say what the parcel is, e.g. “2 dresses”."
                : null;
    if (problem) {
      await showValidationAlert({ title: "Almost there", text: problem });
      return;
    }
    if (sample) {
      await showSuccessAlert({ title: "Sample mode", text: "Nothing is saved while you are looking at sample orders." });
      onClose();
      return;
    }
    setSaving(true);
    try {
      const created = await createTeamOrderApi({
        ...pickup,
        businessId: business?.id,
        pickupPoint: business && placeIndex !== null ? placeIndex : undefined,
        orderNumber: form.orderNumber.trim() || undefined,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        dropoffArea,
        dropoffAddress: form.dropoffAddress.trim(),
        item: form.item.trim(),
        size: form.size,
        notes: form.notes.trim() || undefined,
        channel,
      });
      onCreated(created.id);
      await showSuccessAlert({
        title: `Order ${created.reference} created`,
        text: "The customer gets the tracking SMS and the business gets the pickup code. Confirm the price and assign a rider next.",
      });
    } catch (err) {
      await showValidationAlert({ title: "Order not saved", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow="New order"
      title="Enter an order"
      subtitle="For orders that came by WhatsApp, SMS or a call."
      leading={
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <PlusCircle className="size-5" />
        </span>
      }
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="font-display h-11 rounded-xl border border-stone-200 bg-white px-4 text-sm font-bold text-stone-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="team-order-form"
            disabled={saving}
            className="font-display inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1f7a6c] px-5 text-sm font-bold text-white hover:bg-[#133f3e] disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Create order &amp; text them
          </button>
        </div>
      }
    >
      <form id="team-order-form" onSubmit={(e) => void submit(e)} className="space-y-5">
        <fieldset>
          <legend className={label}>Came in by</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CHANNELS.map(({ id, label: text, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setChannel(id)}
                aria-pressed={channel === id}
                className={cn(
                  "font-display inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold",
                  channel === id
                    ? "border-[#1f7a6c] bg-[#dcf3d9] text-[#133f3e]"
                    : "border-stone-200 bg-white text-stone-600",
                )}
              >
                <Icon className="size-3.5" /> {text}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="rounded-2xl border border-stone-200 p-3.5">
          <p className="font-display text-xs font-bold text-stone-900">Pick up from</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_9rem]">
            <label className="block">
              <span className={label}>Business</span>
              <select value={businessId} onChange={(e) => {
                  setBusinessId(e.target.value);
                  setPickupIndex(null);
                }} className={field}>
                <option value="">Choose the business…</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} · {pickupSummary(b)}
                  </option>
                ))}
                <option value={OTHER}>Not listed: type it in</option>
              </select>
            </label>
            <label className="block">
              <span className={label}>Their order no.</span>
              <input
                value={form.orderNumber}
                onChange={(e) => set("orderNumber", e.target.value)}
                placeholder="Optional"
                className={field}
              />
            </label>
          </div>
          {business && places.length > 1 && (
            <label className="mt-3 block">
              <span className={label}>Which pickup place?</span>
              <select
                value={pickupIndex ?? ""}
                onChange={(e) => setPickupIndex(e.target.value === "" ? null : Number(e.target.value))}
                className={field}
              >
                <option value="">Choose the place…</option>
                {places.map((p, i) => (
                  <option key={i} value={i}>
                    {p.area}
                    {p.address ? ` · ${p.address}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {business && (
            <p className="font-body mt-2 text-xs text-stone-500">
              {place ? `${place.address || place.area} · ` : ""}
              {business.phone}
            </p>
          )}
          {businessId === OTHER && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={label}>Business name</span>
                <input value={form.businessName} onChange={(e) => set("businessName", e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className={label}>Business phone</span>
                <input
                  value={form.businessPhone}
                  onChange={(e) => set("businessPhone", e.target.value)}
                  inputMode="tel"
                  className={field}
                />
              </label>
              <div className="sm:col-span-2">
                <span className={label}>Pickup city and place</span>
                <PlaceFields
                  value={form.pickupArea}
                  onChange={(v) => set("pickupArea", v)}
                  fieldClass={field}
                  labelPrefix="Pickup"
                />
              </div>
              <label className="block sm:col-span-2">
                <span className={label}>Pickup address</span>
                <input
                  value={form.pickupAddress}
                  onChange={(e) => set("pickupAddress", e.target.value)}
                  placeholder="Shop, landmark"
                  className={field}
                />
              </label>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 p-3.5">
          <p className="font-display text-xs font-bold text-stone-900">Deliver to</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Customer name</span>
              <input value={form.customerName} onChange={(e) => set("customerName", e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className={label}>Customer phone</span>
              <input
                value={form.customerPhone}
                onChange={(e) => set("customerPhone", e.target.value)}
                inputMode="tel"
                placeholder="024 000 0000"
                className={field}
              />
            </label>
            <div className="sm:col-span-2">
              <span className={label}>City and place</span>
              <PlaceFields
                value={form.dropoffArea}
                onChange={(v) => set("dropoffArea", v)}
                fieldClass={field}
                labelPrefix="Delivery"
              />
            </div>
            <label className="block sm:col-span-2">
              <span className={label}>Address or landmark</span>
              <input
                value={form.dropoffAddress}
                onChange={(e) => set("dropoffAddress", e.target.value)}
                placeholder="e.g. blue gate near the church"
                className={field}
              />
            </label>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className={label}>What is it?</span>
            <input
              value={form.item}
              onChange={(e) => set("item", e.target.value)}
              placeholder="e.g. 2 dresses"
              className={field}
            />
          </label>
          <fieldset>
            <legend className={label}>Size</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => set("size", s.id)}
                  aria-pressed={form.size === s.id}
                  title={s.hint}
                  className={cn(
                    "font-display h-11 rounded-xl border px-3 text-xs font-bold",
                    form.size === s.id ? "border-[#1f7a6c] bg-[#1f7a6c] text-white" : "border-stone-200 bg-white text-stone-600",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <label className="block">
          <span className={label}>Note for the rider (optional)</span>
          <textarea
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={2}
            placeholder="e.g. call before you arrive"
            className={cn(field, "h-auto py-2.5")}
          />
        </label>
      </form>
    </PlatformModalShell>
  );
}
