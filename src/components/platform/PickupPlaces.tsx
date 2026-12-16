"use client";

import { useState } from "react";
import { Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { CITY_NAMES, cleanPlace, joinPlace, placesIn, splitPlace } from "@/lib/city-places";
import type { DeliveryBusinessRow, PickupPoint } from "@/lib/platform-api";

export const MAX_PICKUP_PLACES = 30;

/** A business's pickup places, main one first. Older businesses only have one. */
export function pickupPointsOf(b: Pick<DeliveryBusinessRow, "area" | "address" | "pickupPoints">): PickupPoint[] {
  return b.pickupPoints?.length ? b.pickupPoints : [{ area: b.area, address: b.address ?? "" }];
}

/** "Kumasi", or "Kumasi +2 more" when they have several. */
export function pickupSummary(b: DeliveryBusinessRow) {
  const more = pickupPointsOf(b).length - 1;
  return more > 0 ? `${b.area} +${more} more` : b.area;
}

/** Trimmed places, or a message saying what is wrong with them. */
export function checkPickupPoints(points: PickupPoint[]): { points: PickupPoint[]; problem: string | null } {
  const clean = points
    .map((p) => ({ area: cleanPlace(p.area), address: p.address?.trim() || undefined }))
    .filter((p, i) => p.area || p.address || points[i]!.area);
  const problem =
    clean.length === 0
      ? "Add at least one pickup place."
      : clean.some((p) => p.area.length < 2)
        ? "Choose the city and town for every pickup place."
        : null;
  return { points: clean, problem };
}

const TYPE_IT = "__type";

/** Choose the city, then the exact place in it: from the list, or typed. */
export function PlaceFields({
  value,
  onChange,
  fieldClass,
  labelPrefix,
}: {
  value: string;
  onChange: (value: string) => void;
  fieldClass: string;
  /** For screen readers, e.g. "Pickup place 2". */
  labelPrefix: string;
}) {
  const { city, place } = splitPlace(value);
  const known = placesIn(city);
  const [wantsToType, setWantsToType] = useState(false);
  const typing = Boolean(city) && (wantsToType || (place !== "" && !known.includes(place)));

  return (
    <div className="grid items-start gap-2 sm:grid-cols-2">
      <div>
        <span className="font-display mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">
          City
        </span>
        <select
          value={city}
          onChange={(e) => {
            setWantsToType(false);
            onChange(joinPlace(e.target.value, ""));
          }}
          className={fieldClass}
          aria-label={`${labelPrefix}: city`}
        >
          <option value="" disabled>
            Choose the city…
          </option>
          {CITY_NAMES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div>
        <span className="font-display mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">
          Town
        </span>
        {typing ? (
          <div>
            <input
              autoFocus={wantsToType}
              value={place}
              onChange={(e) => {
                setWantsToType(true);
                onChange(joinPlace(city, e.target.value));
              }}
              maxLength={60}
              autoComplete="off"
              placeholder={`Type the town in ${city}`}
              className={fieldClass}
              aria-label={`${labelPrefix}: town`}
            />
            <button
              type="button"
              onClick={() => {
                setWantsToType(false);
                onChange(joinPlace(city, ""));
              }}
              className="font-body mt-1 text-[11px] text-stone-500 underline underline-offset-2 hover:text-stone-900"
            >
              Choose from the list instead
            </button>
          </div>
        ) : (
          <select
            value={place}
            disabled={!city}
            onChange={(e) => {
              if (e.target.value === TYPE_IT) setWantsToType(true);
              else onChange(joinPlace(city, e.target.value));
            }}
            className={`${fieldClass} disabled:opacity-50`}
            aria-label={`${labelPrefix}: town`}
          >
            <option value="">{city ? `Choose the town in ${city}…` : "Choose the city first"}</option>
            <option value={TYPE_IT}>✎ Type another town…</option>
            {known.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/** One row per pickup place, with "Add another". */
export function PickupPlacesEditor({
  points,
  onChange,
}: {
  points: PickupPoint[];
  onChange: (points: PickupPoint[]) => void;
}) {
  const field =
    "font-body w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[var(--platform-orange)] focus:bg-white";
  const update = (index: number, patch: Partial<PickupPoint>) =>
    onChange(points.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  return (
    <div className="space-y-2">
      {points.map((point, index) => (
        <div key={index} className="rounded-xl border border-stone-200 bg-white p-2.5">
          <div className="mb-1.5 flex min-h-6 items-center justify-between">
            <span className="font-display flex items-center gap-1 text-[11px] font-bold text-stone-600">
              <MapPin className="size-3 text-[#1f7a6c]" />
              {index === 0 ? "Main pickup place" : `Pickup place ${index + 1}`}
            </span>
            {points.length > 1 && (
              <button
                type="button"
                onClick={() => onChange(points.filter((_, i) => i !== index))}
                className="font-body inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
                aria-label={`Remove pickup place ${index + 1}`}
              >
                <Trash2 className="size-3" /> Remove
              </button>
            )}
          </div>
          <div className="space-y-2">
            <PlaceFields
              value={point.area}
              onChange={(area) => update(index, { area })}
              fieldClass={field}
              labelPrefix={`Pickup place ${index + 1}`}
            />
            <input
              value={point.address ?? ""}
              onChange={(e) => update(index, { address: e.target.value })}
              maxLength={240}
              placeholder="Shop, street or landmark, e.g. opposite Melcom"
              className={field}
              aria-label={`Address of pickup place ${index + 1}`}
            />
          </div>
        </div>
      ))}
      {points.length < MAX_PICKUP_PLACES && (
        <button
          type="button"
          onClick={() => onChange([...points, { area: "", address: "" }])}
          className="font-display inline-flex items-center gap-1.5 rounded-xl border border-dashed border-stone-300 px-3 py-2 text-xs font-bold text-stone-700 hover:border-stone-500"
        >
          <Plus className="size-3.5" /> Add another pickup place
        </button>
      )}
    </div>
  );
}

/** Edit the pickup places of a business already added. */
export function PickupPlacesCard({
  business,
  saving,
  onSave,
}: {
  business: DeliveryBusinessRow;
  saving: boolean;
  onSave: (points: PickupPoint[]) => void;
}) {
  const [points, setPoints] = useState<PickupPoint[]>(() => pickupPointsOf(business));
  const key = (list: PickupPoint[]) => JSON.stringify(checkPickupPoints(list).points);
  const changed = key(points) !== key(pickupPointsOf(business));
  const checked = checkPickupPoints(points);

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <h3 className="font-display text-sm font-bold text-stone-900">Pickup places</h3>
      <p className="font-body mb-3 mt-0.5 text-xs text-stone-500">
        Everywhere riders can collect from. The main place is used when an order doesn&apos;t say which one.
      </p>
      <PickupPlacesEditor points={points} onChange={setPoints} />
      {changed && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving || Boolean(checked.problem)}
            onClick={() => {
              setPoints(checked.points);
              onSave(checked.points);
            }}
            className="font-display inline-flex items-center gap-1.5 rounded-xl bg-[#1f7a6c] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#133f3e] disabled:opacity-60"
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />} Save pickup places
          </button>
          {checked.problem && <span className="font-body text-xs text-rose-700">{checked.problem}</span>}
        </div>
      )}
    </div>
  );
}
