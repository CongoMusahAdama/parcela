"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, Save } from "lucide-react";
import {
  fetchPickupHubApi,
  savePickupHubApi,
  type PickupHub,
} from "@/lib/platform-api";
import { showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";

const field =
  "font-body h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-base text-stone-900 outline-none focus:border-stone-500 sm:text-sm";

/**
 * Parcela's pickup point in Accra: where businesses bring packed parcels.
 * Shown in the business's order SMS and to riders once a parcel has arrived.
 */
export function PickupHubCard({ city = "Accra" }: { city?: string }) {
  const [hub, setHub] = useState<PickupHub | null>(null);
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHub(null);
    fetchPickupHubApi(city)
      .then((h) => {
        setHub(h);
        setSaved(JSON.stringify(h));
      })
      .catch(() => setHub(null));
  }, [city]);

  if (!hub) return null;
  const changed = JSON.stringify(hub) !== saved;

  async function save() {
    if (!hub) return;
    setSaving(true);
    try {
      const next = await savePickupHubApi({ ...hub, city });
      setHub(next);
      setSaved(JSON.stringify(next));
      await showSuccessAlert({
        title: "Pickup point saved",
        text: "New orders tell businesses to bring parcels here.",
      });
    } catch (err) {
      await showValidationAlert({
        title: "Could not save",
        text: err instanceof Error ? err.message : "Try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm">
      <h2 className="font-display flex items-center gap-2 text-base font-bold text-stone-900">
        <MapPin className="size-4 text-sky-600" /> {city} pickup point
      </h2>
      <p className="font-body mt-1 text-xs text-stone-500">
        Where businesses bring packed parcels. Riders are alerted when your team
        ticks a parcel Arrived here. Also shown on the website under Our
        locations.
      </p>
      <div className="mt-3 space-y-2">
        <label className="font-body block text-xs text-stone-500">
          Place
          <input
            id="hub-area"
            value={hub.area}
            onChange={(e) => setHub({ ...hub, area: e.target.value })}
            className={`${field} mt-1`}
          />
        </label>
        <label className="font-body block text-xs text-stone-500">
          Address or landmark
          <input
            id="hub-address"
            value={hub.address}
            placeholder="e.g. Shop 4, near Kaneshie Market"
            onChange={(e) => setHub({ ...hub, address: e.target.value })}
            className={`${field} mt-1`}
          />
        </label>
        <label className="font-body block text-xs text-stone-500">
          Phone at the pickup point
          <input
            id="hub-phone"
            type="tel"
            value={hub.phone}
            placeholder="e.g. 053 635 3665"
            onChange={(e) => setHub({ ...hub, phone: e.target.value })}
            className={`${field} mt-1`}
          />
        </label>
      </div>
      <button
        type="button"
        disabled={!changed || saving}
        onClick={() => void save()}
        className="font-display mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white disabled:opacity-50"
      >
        {saving ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}{" "}
        Save pickup point
      </button>
    </section>
  );
}
