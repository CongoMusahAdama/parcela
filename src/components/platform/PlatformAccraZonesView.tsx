"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  FileDown,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Save,
  Search,
  Send,
  Undo2,
  X,
} from "lucide-react";
import {
  busyText,
  distanceRule,
  rangeForKm,
  rangeText,
  roadKmBetween,
  type Range,
} from "@/lib/accra-zones";
import {
  fetchAccraZonesApi,
  saveAccraZonesApi,
  type AccraZonesState,
  type BusyHours,
} from "@/lib/platform-api";
import { formatPlatformWhen } from "@/lib/platform-demo";
import {
  showConfirmDialog,
  showSuccessAlert,
  showValidationAlert,
} from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

/** Each zone's colour on its card and in the PDF. */
const ZONE_COLOR: Record<string, string> = {
  central: "#0f766e",
  north: "#2563eb",
  east: "#ea580c",
  tema: "#7c3aed",
  west: "#db2777",
};

/** Cities with zone prices. Sekondi-Takoradi's places are added when the team sends them. */
const CITIES = [
  { id: "accra", name: "Accra", ready: true },
  { id: "sekondi-takoradi", name: "Sekondi-Takoradi", ready: false },
] as const;
type CityId = (typeof CITIES)[number]["id"];

type Draft = Record<string, { low: string; high: string }>;

const toDraft = (prices: Record<string, Range>): Draft =>
  Object.fromEntries(
    Object.entries(prices).map(([k, [lo, hi]]) => [
      k,
      { low: String(lo), high: String(hi) },
    ]),
  );
const pos = (v: string) => {
  const n = Number(v);
  return v.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
};
/** Places with a price; one box filled means low = high. */
const toPrices = (d: Draft): Record<string, Range> => {
  const out: Record<string, Range> = {};
  for (const [k, { low, high }] of Object.entries(d)) {
    const lo = pos(low) ?? pos(high);
    const hi = pos(high) ?? pos(low);
    if (lo != null && hi != null) out[k] = lo <= hi ? [lo, hi] : [hi, lo];
  }
  return out;
};
const same = (a: Record<string, Range>, b: Record<string, Range>) => {
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length &&
    ka.every((k) => a[k]?.[0] === b[k]?.[0] && a[k]?.[1] === b[k]?.[1])
  );
};
const select =
  "font-body h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-900 outline-none focus:border-stone-400";

/**
 * Accra zone prices: a price range per place, picked up in Kaneshie, with its
 * distance. A draft until published; never shown on the website.
 */
export function PlatformAccraZonesView() {
  const [data, setData] = useState<AccraZonesState | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [busyHours, setBusyHours] = useState<BusyHours | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "publish" | "pdf" | null>(null);
  const [city, setCity] = useState<CityId>("accra");
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  /** Priced places opened with Edit. */
  const [editing, setEditing] = useState<Set<string>>(new Set());
  const [calcFrom, setCalcFrom] = useState("Madina");
  const [calcTo, setCalcTo] = useState("Spintex");

  useEffect(() => {
    fetchAccraZonesApi()
      .then((x) => {
        setData(x);
        setDraft(toDraft(x.draft));
        setBusyHours(x.busyDraft);
      })
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the Accra prices.",
        ),
      );
  }, []);

  const prices = useMemo(() => toPrices(draft), [draft]);
  const rule = useMemo(
    () => (data ? distanceRule(data.coords, data.pickup, prices) : null),
    [data, prices],
  );

  if (error)
    return (
      <main className="operator-portal-main">
        <p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </p>
      </main>
    );
  if (!data)
    return (
      <main className="operator-portal-main">
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading Accra prices…
        </p>
      </main>
    );

  const places = data.zones.flatMap((z) => z.places);
  const total = places.length;
  const priced = Object.keys(prices).length;
  const busyNow = busyHours ?? data.busyDraft;
  const busyKey = JSON.stringify(busyNow);
  const unsaved =
    !same(prices, data.draft) || busyKey !== JSON.stringify(data.busyDraft);
  const unpublished =
    !same(prices, data.live) || busyKey !== JSON.stringify(data.busyLive);
  const setBusyField = (patch: Partial<BusyHours>) =>
    setBusyHours({ ...busyNow, ...patch });
  const live = Boolean(data.publishedAt) && !unpublished;
  /** The places a card shows, after the search and the "No price yet" filter. */
  const shown = (list: string[]) =>
    list.filter(
      (p) =>
        (!missingOnly || !prices[p]) &&
        (!query.trim() || p.toLowerCase().includes(query.trim().toLowerCase())),
    );
  const km = (place: string) => roadKmBetween(data.coords, data.pickup, place);

  const calcKm = roadKmBetween(data.coords, calcFrom, calcTo);
  const calcRange: Range | null =
    calcFrom === data.pickup
      ? (prices[calcTo] ?? null)
      : rule && calcKm != null
        ? rangeForKm(rule, calcKm)
        : null;

  function setBox(place: string, side: "low" | "high", value: string) {
    const t = value.replace(/[^0-9.]/g, "");
    setDraft((d) => {
      const cur = d[place] ?? { low: "", high: "" };
      const next = { ...cur, [side]: t };
      // Typing the low price fills the high one until it is changed.
      if (side === "low" && (cur.high === "" || cur.high === cur.low))
        next.high = t;
      return { ...d, [place]: next };
    });
  }

  async function save(publish: boolean) {
    if (publish) {
      const off = total - priced;
      const ok = await showConfirmDialog({
        title: `Publish ${priced} Accra prices?`,
        text: `New Accra orders use them at once. Other Accra pickups are priced by distance from these.${off ? ` ${off} places have no price yet: they keep today’s Accra price (GH₵ 70).` : ""} The website price list doesn't show them.`,
        confirmText: "Yes, publish",
        cancelText: "Not yet",
      });
      if (!ok) return;
    }
    setBusy(publish ? "publish" : "save");
    try {
      const next = await saveAccraZonesApi(prices, busyNow, publish);
      setData(next);
      setDraft(toDraft(next.draft));
      setBusyHours(next.busyDraft);
      setEditing(new Set());
      await showSuccessAlert(
        publish
          ? {
              title: "Published",
              text: "New Accra orders use these prices now. Orders already booked keep their price.",
            }
          : {
              title: "Draft saved",
              text: "Nothing changes for orders until you press Publish.",
            },
      );
    } catch (err) {
      await showValidationAlert({
        title: "Could not save",
        text: err instanceof Error ? err.message : "Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (!data) return;
    setBusy("pdf");
    try {
      const { buildFeeSheetPdf } = await import("@/lib/accra-zones-pdf");
      const pdf = await buildFeeSheetPdf({
        pickup: data.pickup,
        busyNote:
          busyNow.on && busyNow.windows.length
            ? `${busyText(busyNow)}: add GHS ${busyNow.extra[0]} to ${busyNow.extra[1]} to the fee`
            : undefined,
        date: new Date(),
        zones: data.zones.map((z) => ({
          name: z.name,
          label: z.id === "central" ? "Zone 1" : "Outer",
          color: ZONE_COLOR[z.id] ?? "#44403c",
          places: z.places.map((p) => ({
            name: p,
            km: km(p),
            range: prices[p],
          })),
        })),
      });
      pdf.save("Parcela Accra delivery prices.pdf");
    } catch (err) {
      await showValidationAlert({
        title: "Could not make the PDF",
        text: err instanceof Error ? err.message : "Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  const zonesShown = data.zones.filter(
    (zone) =>
      (zoneFilter === "all" || zone.id === zoneFilter) &&
      shown(zone.places).length > 0,
  );
  const status = live
    ? {
        tone: "bg-emerald-50 text-emerald-800 ring-emerald-200",
        text: `Live · ${formatPlatformWhen(data.publishedAt!)}`,
      }
    : data.publishedAt
      ? {
          tone: "bg-amber-50 text-amber-900 ring-amber-200",
          text: "Changes not published",
        }
      : {
          tone: "bg-amber-50 text-amber-900 ring-amber-200",
          text: "Draft · not live",
        };

  return (
    <main className="operator-portal-main space-y-4 pb-40 sm:space-y-5 md:pb-28">
      {/* Title */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">
            Delivery
          </p>
          <h1 className="font-display text-xl font-bold tracking-tight text-stone-900 md:mt-1 md:text-2xl">
            Zone prices
          </h1>
          <span
            className={cn(
              "font-display mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1",
              status.tone,
            )}
          >
            {live ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <span className="size-1.5 rounded-full bg-current" />
            )}
            {status.text}
          </span>
          <p className="font-body mt-2 hidden max-w-2xl text-sm text-stone-600 md:block">
            A price range per place, for any parcel size. Accra is picked up in{" "}
            <b className="font-semibold text-stone-800">{data.pickup}</b>. Only
            the team sees these: the website keeps showing its own prices.
          </p>
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void downloadPdf()}
          className="font-display inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#133f3e] px-3.5 text-sm font-bold text-white shadow-sm disabled:opacity-60"
        >
          {busy === "pdf" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <FileDown className="size-4" />
          )}
          <span className="hidden sm:inline">Price list</span> PDF
        </button>
      </header>

      {/* City, zone, search */}
      <div className="space-y-2.5">
        <div
          className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-200/60 p-1 sm:inline-grid sm:w-auto"
          role="tablist"
          aria-label="City"
        >
          {CITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={city === c.id}
              onClick={() => setCity(c.id)}
              className={cn(
                "font-display flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors",
                city === c.id
                  ? "bg-white text-stone-900 shadow-sm"
                  : "text-stone-500",
              )}
            >
              {c.name}
              {!c.ready && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                  Soon
                </span>
              )}
            </button>
          ))}
        </div>

        {city === "accra" && (
          <>
            <div
              className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0"
              aria-label="Zone"
            >
              {[{ id: "all", name: "All Accra" }, ...data.zones].map((z) => {
                const color =
                  z.id === "all" ? "#1c1917" : (ZONE_COLOR[z.id] ?? "#44403c");
                const on = zoneFilter === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setZoneFilter(z.id)}
                    className="font-display h-9 shrink-0 rounded-full border bg-white px-3.5 text-xs font-bold transition-colors"
                    style={
                      on
                        ? {
                            background: color,
                            borderColor: color,
                            color: "#fff",
                          }
                        : { borderColor: `${color}40`, color }
                    }
                  >
                    {z.name}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <label className="relative block min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="zone-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a place"
                  className="font-body h-11 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-stone-400"
                />
              </label>
              <button
                type="button"
                aria-pressed={missingOnly}
                onClick={() => setMissingOnly((v) => !v)}
                className={cn(
                  "font-display h-11 shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors sm:px-4 sm:text-sm",
                  missingOnly
                    ? "border-amber-500 bg-amber-50 text-amber-900"
                    : "border-stone-200 bg-white text-stone-700",
                )}
              >
                No price · {total - priced}
              </button>
            </div>
          </>
        )}
      </div>

      {city !== "accra" ? (
        <section className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center">
          <MapPin className="mx-auto size-8 text-stone-300" />
          <h2 className="font-display mt-2 text-lg font-bold text-stone-900">
            Sekondi-Takoradi zones are coming
          </h2>
          <p className="font-body mx-auto mt-1 max-w-md text-sm text-stone-600">
            Send the areas and the pickup point, grouped like Accra, and they
            will be added here with distances and price boxes. Until then
            Sekondi-Takoradi orders keep today&apos;s prices.
          </p>
        </section>
      ) : (
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {zonesShown.length === 0 && (
            <p className="font-body rounded-2xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-sm text-stone-500 sm:col-span-2 xl:col-span-3">
              No place matches. Try another search or filter.
            </p>
          )}
          {zonesShown.map((zone) => {
            const color = ZONE_COLOR[zone.id] ?? "#44403c";
            const done = zone.places.filter((p) => prices[p]).length;
            return (
              <section
                key={zone.id}
                className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                style={{ borderColor: `${color}40` }}
              >
                <div
                  className="px-4 pb-3 pt-3.5 text-white"
                  style={{ background: color }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold">
                      {zone.name}
                    </h2>
                    <span className="font-display rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                      {zone.id === "central" ? "Zone 1" : zone.group}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/30">
                    <div
                      className="h-full rounded-full bg-white transition-all"
                      style={{ width: `${(done / zone.places.length) * 100}%` }}
                    />
                  </div>
                  <p className="font-body mt-1 text-[11px] text-white/90">
                    {done} of {zone.places.length} priced
                  </p>
                </div>
                <ul className="divide-y divide-stone-100">
                  {shown(zone.places).map((place) => (
                    <PlaceRow
                      key={place}
                      place={place}
                      pickup={data.pickup}
                      color={color}
                      km={km(place)}
                      value={draft[place] ?? { low: "", high: "" }}
                      price={prices[place]}
                      changed={
                        Boolean(data.publishedAt) &&
                        !sameRange(data.live[place], prices[place])
                      }
                      locked={Boolean(prices[place]) && !editing.has(place)}
                      onEdit={() => setEditing((s) => new Set(s).add(place))}
                      onDone={() =>
                        setEditing((s) => {
                          const next = new Set(s);
                          next.delete(place);
                          return next;
                        })
                      }
                      onCancel={() => {
                        const saved = data.draft[place];
                        setDraft((d) => {
                          const next = { ...d };
                          if (saved)
                            next[place] = {
                              low: String(saved[0]),
                              high: String(saved[1]),
                            };
                          else delete next[place];
                          return next;
                        });
                        setEditing((s) => {
                          const next = new Set(s);
                          next.delete(place);
                          return next;
                        });
                      }}
                      onChange={(side, v) => {
                        setEditing((s) =>
                          s.has(place) ? s : new Set(s).add(place),
                        );
                        setBox(place, side, v);
                      }}
                    />
                  ))}
                </ul>
              </section>
            );
          })}

          <BusyCard busy={busyNow} onChange={setBusyField} />

          <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <h2 className="font-display flex items-center gap-2 text-base font-bold text-stone-900">
              <Calculator className="size-4 text-stone-400" /> Another pickup
            </h2>
            <p className="font-body mt-1 text-xs text-stone-500">
              When the pickup isn&apos;t {data.pickup}, the price is worked out
              by road distance from your prices.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  ["calc-from", "Pickup", calcFrom, setCalcFrom],
                  ["calc-to", "Drop-off", calcTo, setCalcTo],
                ] as const
              ).map(([id, label, value, set]) => (
                <label
                  key={id}
                  className="font-body min-w-0 text-xs text-stone-500"
                >
                  {label}
                  <select
                    id={id}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    className={cn(select, "mt-1")}
                  >
                    {places.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-stone-50 px-3 py-3 ring-1 ring-stone-200">
              <p className="font-display text-2xl font-bold text-stone-900">
                {calcRange ? rangeText(calcRange) : "No price yet"}
              </p>
              <p className="font-body mt-0.5 text-xs text-stone-500">
                {calcKm != null && `≈ ${calcKm} km by road. `}
                {calcFrom === data.pickup
                  ? "The price set above."
                  : rule
                    ? "Worked out by distance, rounded to 5."
                    : "Add some prices first."}
              </p>
              {calcRange && busyNow.on && busyNow.windows.length > 0 && (
                <p className="font-body mt-1.5 text-xs font-semibold text-amber-800">
                  Busy hours:{" "}
                  {rangeText([
                    calcRange[0] + busyNow.extra[0],
                    calcRange[1] + busyNow.extra[1],
                  ])}
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {data.publishedBy && (
        <p className="font-body text-xs text-stone-500">
          Last published {formatPlatformWhen(data.publishedAt!)} by{" "}
          {data.publishedBy}.
        </p>
      )}

      {/* Save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur md:left-[var(--platform-sidebar-width,0px)] md:pt-3">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="font-body text-xs text-stone-600 md:text-sm">
            <b className="font-semibold text-stone-900">
              {priced} of {total}
            </b>{" "}
            priced
            {unsaved
              ? " · draft not saved"
              : unpublished
                ? " · not published"
                : ""}
          </p>
          <div className="flex gap-2">
            {unsaved && (
              <button
                type="button"
                aria-label="Undo changes"
                title="Undo changes"
                onClick={() => {
                  setDraft(toDraft(data.draft));
                  setBusyHours(data.busyDraft);
                  setEditing(new Set());
                }}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-600"
              >
                <Undo2 className="size-4" />
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null || !unsaved}
              onClick={() => void save(false)}
              className="font-display inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-stone-800 disabled:opacity-50 md:flex-none"
            >
              {busy === "save" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}{" "}
              Save draft
            </button>
            <button
              type="button"
              disabled={busy !== null || !unpublished || priced === 0}
              onClick={() => void save(true)}
              className="font-display inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50 md:flex-none"
            >
              {busy === "publish" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}{" "}
              Publish
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

const sameRange = (a?: Range, b?: Range) =>
  (a?.[0] ?? null) === (b?.[0] ?? null) &&
  (a?.[1] ?? null) === (b?.[1] ?? null);

/**
 * One place. With a saved price it is locked (price + Edit); Edit opens the
 * Low / High boxes, Done locks it again. A place without a price is open.
 */
function PlaceRow({
  place,
  pickup,
  color,
  km,
  value,
  price,
  changed,
  locked,
  onEdit,
  onDone,
  onCancel,
  onChange,
}: {
  place: string;
  pickup: string;
  color: string;
  km: number | null;
  value: { low: string; high: string };
  price?: Range;
  changed: boolean;
  locked: boolean;
  onEdit: () => void;
  onDone: () => void;
  onCancel: () => void;
  onChange: (side: "low" | "high", value: string) => void;
}) {
  const editing = !locked;
  const hadPrice = Boolean(price) || value.low !== "" || value.high !== "";
  return (
    <li
      className={cn("px-4 py-3 transition-colors", editing && "bg-stone-50/80")}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-body truncate text-[11px] text-stone-500">
            {pickup} →{" "}
            {km == null ? "" : km === 0 ? "pickup point" : `≈ ${km} km`}
          </p>
          <p className="font-display flex items-center gap-1.5 truncate text-sm font-bold text-stone-900">
            {place}
            {changed && (
              <span
                className="size-1.5 shrink-0 rounded-full bg-amber-500"
                title="Changed, not published yet"
              />
            )}
          </p>
        </div>
        {locked ? (
          <>
            <span
              className="font-display shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-bold"
              style={{ background: `${color}14`, color }}
            >
              {rangeText(price)}
            </span>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit the price to ${place}`}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-900"
            >
              <Pencil className="size-4" />
            </button>
          </>
        ) : (
          !hadPrice && (
            <span className="font-body shrink-0 text-[11px] font-semibold text-stone-400">
              No price
            </span>
          )
        )}
      </div>
      {editing && (
        <div className="mt-2 flex items-center gap-2">
          {(["low", "high"] as const).map((side) => (
            <label
              key={side}
              className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 focus-within:border-stone-500"
              style={price ? { borderColor: color } : undefined}
            >
              <span className="font-body shrink-0 text-[11px] text-stone-500">
                {side === "low" ? "Low" : "High"}
              </span>
              <input
                value={value[side]}
                inputMode="decimal"
                placeholder="0"
                aria-label={`${side === "low" ? "Lowest" : "Highest"} price, ${pickup} to ${place}`}
                onChange={(e) => onChange(side, e.target.value)}
                className="font-display h-full w-full min-w-0 bg-transparent text-right text-base font-bold text-stone-900 outline-none"
              />
            </label>
          ))}
          {locked === false && hadPrice && (
            <>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-500"
              >
                <X className="size-4" />
              </button>
              <button
                type="button"
                onClick={onDone}
                disabled={!price}
                aria-label="Done"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40"
                style={{ background: color }}
              >
                <Check className="size-4" />
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Busy hours: an on/off switch, the times, weekdays only, and the extra. */
function BusyCard({
  busy,
  onChange,
}: {
  busy: BusyHours;
  onChange: (patch: Partial<BusyHours>) => void;
}) {
  return (
    <section className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display flex items-center gap-2 text-base font-bold text-stone-900">
          <Clock className="size-4 text-amber-500" /> Busy hours
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={busy.on}
          aria-label="Busy hours on"
          onClick={() => onChange({ on: !busy.on })}
          className={cn(
            "relative h-7 w-12 shrink-0 rounded-full transition-colors",
            busy.on ? "bg-amber-500" : "bg-stone-300",
          )}
        >
          <span
            className={cn(
              "absolute top-1 size-5 rounded-full bg-white shadow transition-all",
              busy.on ? "left-6" : "left-1",
            )}
          />
        </button>
      </div>
      <p className="font-body mt-1 text-xs text-stone-500">
        Orders booked in these hours (Ghana time) cost a little more.
      </p>
      <div
        className={cn(
          "mt-3 space-y-2",
          !busy.on && "pointer-events-none opacity-50",
        )}
      >
        {busy.windows.map((w, i) => (
          <div key={i} className="flex items-center gap-2">
            {(["from", "to"] as const).map((side) => (
              <input
                key={side}
                type="time"
                aria-label={side === "from" ? "Busy from" : "Busy until"}
                value={w[side]}
                onChange={(e) =>
                  onChange({
                    windows: busy.windows.map((x, j) =>
                      j === i ? { ...x, [side]: e.target.value } : x,
                    ),
                  })
                }
                className="font-display h-11 min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-2 text-sm font-bold text-stone-900 outline-none focus:border-stone-500"
              />
            ))}
            <button
              type="button"
              aria-label="Remove these hours"
              onClick={() =>
                onChange({ windows: busy.windows.filter((_, j) => j !== i) })
              }
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:text-rose-600"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        {busy.windows.length < 6 && (
          <button
            type="button"
            onClick={() =>
              onChange({
                windows: [...busy.windows, { from: "12:00", to: "13:00" }],
              })
            }
            className="font-display inline-flex h-10 items-center gap-1 rounded-xl border border-dashed border-stone-300 px-3 text-xs font-bold text-stone-700"
          >
            <Plus className="size-3.5" /> Add busy time
          </button>
        )}
        <label className="font-body flex min-h-11 items-center gap-2.5 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={busy.weekdaysOnly}
            onChange={(e) => onChange({ weekdaysOnly: e.target.checked })}
            className="size-5 accent-amber-600"
          />
          Weekdays only (Mon–Fri)
        </label>
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as const).map((k) => (
            <label
              key={k}
              className="flex h-11 min-w-0 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 focus-within:border-stone-500"
            >
              <span className="font-body shrink-0 text-[11px] text-stone-500">
                {k === 0 ? "Low +" : "High +"}
              </span>
              <input
                inputMode="decimal"
                value={String(busy.extra[k])}
                aria-label={
                  k === 0 ? "Extra on the low price" : "Extra on the high price"
                }
                onChange={(e) => {
                  const extra: [number, number] = [...busy.extra];
                  extra[k] =
                    Number(e.target.value.replace(/[^0-9.]/g, "")) || 0;
                  onChange({ extra });
                }}
                className="font-display h-full w-full min-w-0 bg-transparent text-right text-base font-bold text-stone-900 outline-none"
              />
            </label>
          ))}
        </div>
        {busy.windows.length > 0 && (
          <p className="font-body rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {busyText(busy)}: GH₵ 45 – 55 becomes{" "}
            <b>{rangeText([45 + busy.extra[0], 55 + busy.extra[1]])}</b>.
          </p>
        )}
      </div>
    </section>
  );
}
