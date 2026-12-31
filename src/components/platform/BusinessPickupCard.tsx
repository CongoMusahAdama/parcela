"use client";

import { useState } from "react";
import { ChevronDown, Loader2, MapPin } from "lucide-react";
import { checkPickupPoints, PickupPlacesEditor, pickupPointsOf } from "@/components/platform/PickupPlaces";
import { splitPlace } from "@/lib/city-places";
import { parcelaPickupFor, pickupName } from "@/lib/business-pickup";
import { useLocations } from "@/lib/locations";
import type { DeliveryBusinessRow, PickupPoint, RiderCall } from "@/lib/platform-api";
import { cn } from "@/lib/utils";

const OPTIONS: { id: RiderCall; title: string; text: string }[] = [
  { id: "at-pickup", title: "Our pickup point", text: "For online sellers. They bring packed parcels to us. Riders are called when your team ticks Arrived." },
  { id: "packed", title: "At their place", text: "For food and businesses with a fixed shop. A rider collects from the shop once they say it's packed." },
  { id: "now", title: "At their place, straight away", text: "Riders are called when the order comes in. Website and store orders still wait until they send them." },
];

const townAndCity = (area: string) => {
  const { city, place } = splitPlace(area);
  return [place.trim(), city].filter(Boolean).join(", ");
};

/** Where riders collect this business's parcels: Parcela's own pickup point, unless changed. */
export function BusinessPickupCard({
  business,
  saving,
  onSave,
}: {
  business: DeliveryBusinessRow;
  saving: boolean;
  onSave: (patch: { riderCall?: RiderCall; pickupPoints?: PickupPoint[]; area?: string; address?: string }) => void;
}) {
  const locations = useLocations();
  const saved = pickupPointsOf(business);
  const [points, setPoints] = useState<PickupPoint[]>(saved);
  const [open, setOpen] = useState(false);
  const call = business.riderCall ?? "at-pickup";
  const { city } = splitPlace(saved[0]?.area ?? "");
  const hub = parcelaPickupFor(business, locations);

  const checked = checkPickupPoints(points);
  const changed = JSON.stringify(checked.points) !== JSON.stringify(checkPickupPoints(saved).points);

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h3 className="font-display text-sm font-bold text-stone-900">Pickup</h3>
      <div className="mt-3 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#1f7a6c]">
          <MapPin className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-stone-900">
            {hub ? pickupName(hub) : "Collected from their place"}
          </p>
          <p className="font-body mt-0.5 text-xs text-stone-500">
            {hub
              ? "They pack each order and bring it here. A rider takes it to the customer."
              : call === "at-pickup"
                ? `We have no pickup point in ${city || "this city"} yet, so a rider collects once it's packed.`
                : (OPTIONS.find((o) => o.id === call)?.text ?? "")}
          </p>
        </div>
      </div>
      <dl className="font-body mt-3 border-t border-stone-100 pt-3 text-sm">
        <dt className="text-xs text-stone-500">{saved.length > 1 ? "Shop locations" : "Shop location"}</dt>
        {saved.map((p, i) => (
          <dd key={i} className="font-semibold text-stone-800">
            {[p.address?.trim(), townAndCity(p.area)].filter(Boolean).join(", ")}
          </dd>
        ))}
      </dl>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="font-display mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#1f7a6c]"
      >
        {open ? "Close" : "Change"} <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-3 space-y-4 border-t border-stone-100 pt-4">
          <div role="radiogroup" aria-label="Where riders collect" className="space-y-1.5">
            {OPTIONS.map((o) => {
              const on = call === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={saving}
                  onClick={() => !on && onSave({ riderCall: o.id })}
                  className={cn(
                    "block w-full rounded-lg border px-3 py-2 text-left disabled:opacity-60",
                    on ? "border-[#1f7a6c] bg-emerald-50" : "border-stone-200 hover:border-stone-300",
                  )}
                >
                  <span className="font-display block text-sm font-bold text-stone-900">{o.title}</span>
                  <span className="font-body block text-xs text-stone-600">{o.text}</span>
                </button>
              );
            })}
          </div>
          <div>
            <p className="font-display mb-2 text-xs font-bold text-stone-700">Shop location</p>
            <PickupPlacesEditor points={points} onChange={setPoints} />
            {changed && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving || Boolean(checked.problem)}
                  onClick={() => {
                    setPoints(checked.points);
                    onSave({ pickupPoints: checked.points, area: checked.points[0]!.area, address: checked.points[0]!.address ?? "" });
                  }}
                  className="font-display inline-flex items-center gap-1.5 rounded-lg bg-[#1f7a6c] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {saving && <Loader2 className="size-3.5 animate-spin" />} Save location
                </button>
                {checked.problem && <span className="font-body text-xs text-rose-700">{checked.problem}</span>}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
