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
import { HOME_RANGE } from "@/lib/delivery-pricing";
import { formatPlatformWhen } from "@/lib/platform-demo";
import {
  showConfirmDialog,
  showSuccessAlert,
  showValidationAlert,
} from "@/lib/sweetalert";
import { cn } from "@/lib/utils";
import { PickupHubCard } from "@/components/platform/PickupHubCard";

/** Each zone's colour on its card and in the PDF. */
const ZONE_COLOR: Record<string, string> = {
  central: "#0f766e",
  north: "#2563eb",
  east: "#ea580c",
  tema: "#7c3aed",
  west: "#db2777",
  "tk-central": "#0f766e",
  "tk-sekondi": "#ca8a04",
  "tk-outer": "#2563eb",
  "tk-towns": "#7c3aed",
};

/** Cities with zone prices. Sekondi-Takoradi's places are added when the team sends them. */
const CITIES = [
  { id: "accra", name: "Accra", ready: true },
  { id: "sekondi-takoradi", name: "Sekondi-Takoradi", ready: true },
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
/** Sekondi-Takoradi has one price range for the whole city (GHS). */
const TAKORADI_RANGE: Range = [...HOME_RANGE];
/**
 * The saved draft, with the city range filled in for any Sekondi-Takoradi place
 * that has no price yet. Prices already saved are kept, and nearby towns are
 * left alone. Nothing is saved until the team presses Save draft or Publish.
 */
const withTakoradi = (x: AccraZonesState): Draft => {
  const places = x.zones
    .filter((z) => z.city === "Sekondi-Takoradi" && z.group !== "Inter-town")
    .flatMap((z) => z.places);
  return toDraft({
    ...Object.fromEntries(places.map((p) => [p, TAKORADI_RANGE])),
    ...x.draft,
  });
};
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
  /** One price for every Sekondi-Takoradi place (not the nearby towns). */
  const [flat, setFlat] = useState({
    low: String(TAKORADI_RANGE[0]),
    high: String(TAKORADI_RANGE[1]),
  });
  /** Priced places opened with Edit (a saved price is locked until then). */
  const [editing, setEditing] = useState<Set<string>>(new Set());
  const [calcFrom, setCalcFrom] = useState("Madina");
  const [calcTo, setCalcTo] = useState("Spintex");

  useEffect(() => {
    fetchAccraZonesApi()
      .then((x) => {
        setData(x);
        setDraft(withTakoradi(x));
        setBusyHours(x.busyDraft);
      })
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load the zone prices.",
        ),
      );
  }, []);

  const prices = useMemo(() => toPrices(draft), [draft]);
  const cityName = CITIES.find((c) => c.id === city)?.name ?? "Accra";
  const rule = useMemo(() => {
    if (!data) return null;
    const own = new Set(
      data.zones
        .filter((z) => (z.city ?? "Accra") === cityName)
        .flatMap((z) => z.places),
    );
    const cityPrices = Object.fromEntries(
      Object.entries(prices).filter(([p]) => own.has(p)),
    );
    return distanceRule(
      data.coords,
      data.pickups?.[cityName] ?? data.pickup,
      cityPrices,
    );
  }, [data, prices, cityName]);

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
          <Loader2 className="size-4 animate-spin" /> Loading zone prices…
        </p>
      </main>
    );

  const pickup = data.pickups?.[cityName] ?? data.pickup;
  const cityZones = data.zones.filter((z) => (z.city ?? "Accra") === cityName);
  const hasZones = cityZones.length > 0;
  const places = cityZones.flatMap((z) => z.places);
  const total = places.length;
  const priced = places.filter((p) => prices[p]).length;
  const allPlaces = data.zones.flatMap((z) => z.places);
  const pricedAll = Object.keys(prices).length;
  const from = places.includes(calcFrom)
    ? calcFrom
    : (places[1] ?? places[0] ?? "");
  const to = places.includes(calcTo)
    ? calcTo
    : (places[places.length - 1] ?? "");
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
  const km = (place: string) => roadKmBetween(data.coords, pickup, place);

  const calcKm = roadKmBetween(data.coords, from, to);
  /** Far towns are never priced from the city's own prices. */
  const towns = cityZones
    .filter((z) => z.group === "Inter-town")
    .flatMap((z) => z.places);
  const flatPlaces = places.filter((p) => !towns.includes(p));
  const flatRange = toPrices({ all: flat }).all;
  const flatDone =
    Boolean(flatRange) &&
    flatPlaces.every(
      (p) => prices[p]?.[0] === flatRange[0] && prices[p]?.[1] === flatRange[1],
    );
  const townNoPrice = [from, to].some((p) => towns.includes(p) && !prices[p]);
  const calcRange: Range | null =
    from === pickup
      ? (prices[to] ?? null)
      : townNoPrice
        ? null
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

  function applyFlat() {
    if (!flatRange) return;
    const box = { low: String(flatRange[0]), high: String(flatRange[1]) };
    setDraft((d) => ({
      ...d,
      ...Object.fromEntries(flatPlaces.map((p) => [p, { ...box }])),
    }));
    setEditing(new Set());
  }

  async function save(publish: boolean) {
    if (publish) {
      const off = allPlaces.length - pricedAll;
      const ok = await showConfirmDialog({
        title: `Publish ${pricedAll} zone prices?`,
        text: `New orders in Accra and Sekondi-Takoradi use them at once. Other pickups in each city are priced by distance from these.${off ? ` ${off} places have no price yet: they keep today’s prices.` : ""} The website price list doesn't show them.`,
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
              text: "New orders use these prices now. Orders already booked keep their price.",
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
        city: cityName,
        pickup,
        busyNote:
          busyNow.on && busyNow.windows.length
            ? `${busyText(busyNow)}: add GHS ${busyNow.extra[0]} to ${busyNow.extra[1]}`
            : undefined,
        date: new Date(),
        zones: cityZones.map((z) => ({
          name: z.name,
          label: z.note ?? (z.id === "central" ? "Zone 1" : z.group),
          color: ZONE_COLOR[z.id] ?? "#44403c",
          places: z.places.map((p) => ({
            name: p,
            km: km(p),
            range: prices[p],
          })),
        })),
      });
      pdf.save(`Parcela ${cityName} delivery prices.pdf`);
    } catch (err) {
      await showValidationAlert({
        title: "Could not make the PDF",
        text: err instanceof Error ? err.message : "Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="operator-portal-main space-y-4 pb-28 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">
            Delivery
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-stone-900">
            Zone prices
          </h1>
          <p className="font-body mt-1.5 max-w-2xl text-sm text-stone-600">
            A price range per place, for any parcel size. {cityName} is picked
            up in <b className="font-semibold text-stone-800">{pickup}</b>.
            Change them any time and publish again. Only the team sees these:
            the website keeps showing its own prices.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span
            className={cn(
              "font-display inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1",
              live
                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                : "bg-amber-50 text-amber-900 ring-amber-200",
            )}
          >
            {live ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <span className="size-2 rounded-full bg-current" />
            )}
            {live
              ? `Live since ${formatPlatformWhen(data.publishedAt!)}`
              : data.publishedAt
                ? "Changes not published"
                : "Draft · not live"}
          </span>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void downloadPdf()}
            className="font-display inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#133f3e] px-4 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy === "pdf" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileDown className="size-4" />
            )}{" "}
            Price list PDF
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex gap-1 overflow-x-auto"
          role="tablist"
          aria-label="City"
        >
          {CITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={city === c.id}
              onClick={() => {
                setCity(c.id);
                setZoneFilter("all");
              }}
              className={cn(
                "font-display shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
                city === c.id
                  ? "bg-[#133f3e] text-white"
                  : "text-stone-600 hover:bg-stone-100",
              )}
            >
              {c.name}
              {!c.ready && (
                <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                  Soon
                </span>
              )}
            </button>
          ))}
        </div>
        {hasZones && (
          <div
            className="flex gap-1 overflow-x-auto px-1 pb-1 sm:pb-0"
            aria-label="Zone"
          >
            {[{ id: "all", name: `All ${cityName}` }, ...cityZones].map((z) => {
              const color =
                z.id === "all" ? "#1c1917" : (ZONE_COLOR[z.id] ?? "#44403c");
              const on = zoneFilter === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setZoneFilter(z.id)}
                  className="font-display shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors"
                  style={
                    on
                      ? { background: color, borderColor: color, color: "#fff" }
                      : { borderColor: `${color}55`, color }
                  }
                >
                  {z.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {hasZones && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              id="zone-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Find a place, e.g. Spintex`}
              className="font-body h-11 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-stone-400"
            />
          </label>
          <button
            type="button"
            aria-pressed={missingOnly}
            onClick={() => setMissingOnly((v) => !v)}
            className={cn(
              "font-display h-11 shrink-0 rounded-xl border px-4 text-sm font-bold transition-colors",
              missingOnly
                ? "border-amber-500 bg-amber-50 text-amber-900"
                : "border-stone-200 bg-white text-stone-700 hover:border-stone-300",
            )}
          >
            No price yet ({total - priced})
          </button>
        </div>
      )}

      {city === "sekondi-takoradi" && hasZones && (
        <section className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-stone-900">
              One price for all {cityName}
            </h2>
            <p className="font-body mt-0.5 text-xs text-stone-500">
              Fills all {flatPlaces.length} places in the city. Nearby towns
              keep their own prices.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["low", "high"] as const).map((side) => (
              <label
                key={side}
                className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 focus-within:border-stone-500 sm:w-32 sm:flex-none"
              >
                <span className="font-body shrink-0 text-[11px] text-stone-500">
                  {side === "low" ? "Low" : "High"} GH₵
                </span>
                <input
                  value={flat[side]}
                  inputMode="decimal"
                  aria-label={`${side === "low" ? "Lowest" : "Highest"} price for all ${cityName}`}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9.]/g, "");
                    setFlat((f) => ({ ...f, [side]: v }));
                  }}
                  className="font-display h-full w-full min-w-0 bg-transparent text-right text-base font-bold text-stone-900 outline-none sm:text-sm"
                />
              </label>
            ))}
            <button
              type="button"
              disabled={!flatRange || flatDone}
              onClick={applyFlat}
              className="font-display inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#133f3e] px-4 text-sm font-bold text-white disabled:opacity-50 sm:w-auto"
            >
              <Check className="size-4" />{" "}
              {flatDone ? "Applied" : "Apply to all places"}
            </button>
          </div>
        </section>
      )}

      {!hasZones ? (
        <section className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center">
          <MapPin className="mx-auto size-8 text-stone-300" />
          <h2 className="font-display mt-2 text-lg font-bold text-stone-900">
            No zones for {cityName} yet
          </h2>
          <p className="font-body mx-auto mt-1 max-w-md text-sm text-stone-600">
            Send the areas and the pickup point, grouped like Accra, and they
            will be added here with distances and price boxes. Until then
            Sekondi-Takoradi orders keep today’s prices.
          </p>
        </section>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cityZones
            .filter(
              (zone) =>
                (zoneFilter === "all" || zone.id === zoneFilter) &&
                shown(zone.places).length > 0,
            )
            .map((zone) => {
              const color = ZONE_COLOR[zone.id] ?? "#44403c";
              const done = zone.places.filter((p) => prices[p]).length;
              return (
                <section
                  key={zone.id}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                  style={{ borderColor: `${color}4d` }}
                >
                  <div
                    className="px-4 pb-3 pt-4 text-white"
                    style={{ background: color }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold">
                        {zone.name}
                      </h2>
                      <span className="font-display rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                        {zone.note ??
                          (zone.id === "central" ? "Zone 1" : zone.group)}
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/30">
                      <div
                        className="h-full rounded-full bg-white transition-all"
                        style={{
                          width: `${(done / zone.places.length) * 100}%`,
                        }}
                      />
                    </div>
                    <p className="font-body mt-1 flex justify-between text-xs text-white/90">
                      <span>
                        {done} of {zone.places.length} priced
                      </span>
                    </p>
                  </div>
                  <ul
                    className="divide-y divide-stone-200/70 px-3 py-1"
                    style={{ background: `${color}0d` }}
                  >
                    {shown(zone.places).map((place) => {
                      const value = draft[place] ?? { low: "", high: "" };
                      const has = Boolean(prices[place]);
                      const l = data.live[place];
                      const changed =
                        (l?.[0] ?? null) !== (prices[place]?.[0] ?? null) ||
                        (l?.[1] ?? null) !== (prices[place]?.[1] ?? null);
                      const dist = km(place);
                      const locked = has && !editing.has(place);
                      const toggle = () =>
                        setEditing((s) => {
                          const next = new Set(s);
                          if (next.has(place)) next.delete(place);
                          else next.add(place);
                          return next;
                        });
                      return (
                        <li key={place} className="py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-body min-w-0 text-sm leading-snug text-stone-800">
                              <span className="text-stone-500">{pickup} →</span>{" "}
                              <b className="font-semibold text-stone-900">
                                {place}
                              </b>
                              {changed && data.publishedAt && (
                                <span
                                  className="ml-1.5 inline-block size-1.5 rounded-full bg-amber-500 align-middle"
                                  title="Changed, not published yet"
                                />
                              )}
                            </p>
                            <span className="flex shrink-0 items-center gap-1.5">
                              {dist != null && (
                                <span className="font-body rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-600 ring-1 ring-stone-200">
                                  {dist === 0 ? "Pickup point" : `≈ ${dist} km`}
                                </span>
                              )}
                              {has && (
                                <button
                                  type="button"
                                  onClick={toggle}
                                  aria-label={
                                    locked
                                      ? `Edit the price to ${place}`
                                      : `Done editing ${place}`
                                  }
                                  className={cn(
                                    "font-display inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold",
                                    locked
                                      ? "bg-white text-stone-700 ring-1 ring-stone-300"
                                      : "text-white",
                                  )}
                                  style={
                                    locked ? undefined : { background: color }
                                  }
                                >
                                  {locked ? (
                                    <Pencil className="size-3" />
                                  ) : (
                                    <Check className="size-3" />
                                  )}
                                  {locked ? "Edit" : "Done"}
                                </button>
                              )}
                            </span>
                          </div>
                          <div className="mt-1.5 grid grid-cols-2 gap-2">
                            {(["low", "high"] as const).map((side) => (
                              <label
                                key={side}
                                className={cn(
                                  "flex h-10 min-w-0 items-center gap-1 rounded-lg border border-stone-200 px-2.5 focus-within:border-stone-500",
                                  locked ? "bg-stone-100" : "bg-white",
                                )}
                                style={
                                  has && !locked
                                    ? { borderColor: color }
                                    : undefined
                                }
                              >
                                <span className="font-body shrink-0 text-[11px] text-stone-500">
                                  {side === "low" ? "Low" : "High"} GH₵
                                </span>
                                <input
                                  value={value[side]}
                                  inputMode="decimal"
                                  placeholder="0"
                                  disabled={locked}
                                  aria-label={`${side === "low" ? "Lowest" : "Highest"} price, ${pickup} to ${place}`}
                                  onChange={(e) => {
                                    // A new price stays open while typing; Done locks it.
                                    if (!editing.has(place))
                                      setEditing((s) => new Set(s).add(place));
                                    setBox(place, side, e.target.value);
                                  }}
                                  className="font-display h-full w-full min-w-0 bg-transparent text-right text-base font-bold text-stone-900 outline-none disabled:text-stone-500 sm:text-sm"
                                />
                              </label>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}

          <PickupHubCard city={cityName} />

          <section className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-stone-900">
                <Clock className="size-4 text-amber-500" /> Busy hours
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={busyNow.on}
                aria-label="Busy hours on"
                onClick={() => setBusyField({ on: !busyNow.on })}
                className={cn(
                  "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                  busyNow.on ? "bg-amber-500" : "bg-stone-300",
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 size-5 rounded-full bg-white shadow transition-all",
                    busyNow.on ? "left-6" : "left-1",
                  )}
                />
              </button>
            </div>
            <p className="font-body mt-1 text-xs text-stone-500">
              Orders booked in these hours (Ghana time) cost a little more.
              Published with the prices.
            </p>
            <div className={cn("mt-3 space-y-2", !busyNow.on && "opacity-50")}>
              {busyNow.windows.map((w, i) => (
                <div key={i} className="flex items-center gap-2">
                  {(["from", "to"] as const).map((side) => (
                    <input
                      key={side}
                      type="time"
                      aria-label={side === "from" ? "Busy from" : "Busy until"}
                      value={w[side]}
                      disabled={!busyNow.on}
                      onChange={(e) =>
                        setBusyField({
                          windows: busyNow.windows.map((x, j) =>
                            j === i ? { ...x, [side]: e.target.value } : x,
                          ),
                        })
                      }
                      className="font-display h-10 min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2 text-sm font-bold text-stone-900 outline-none focus:border-stone-500"
                    />
                  ))}
                  <button
                    type="button"
                    disabled={!busyNow.on}
                    aria-label="Remove these hours"
                    onClick={() =>
                      setBusyField({
                        windows: busyNow.windows.filter((_, j) => j !== i),
                      })
                    }
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:text-rose-600"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              {busyNow.windows.length < 6 && (
                <button
                  type="button"
                  disabled={!busyNow.on}
                  onClick={() =>
                    setBusyField({
                      windows: [
                        ...busyNow.windows,
                        { from: "12:00", to: "13:00" },
                      ],
                    })
                  }
                  className="font-display inline-flex items-center gap-1 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-xs font-bold text-stone-700"
                >
                  <Plus className="size-3.5" /> Add busy time
                </button>
              )}
              <label className="font-body flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={busyNow.weekdaysOnly}
                  disabled={!busyNow.on}
                  onChange={(e) =>
                    setBusyField({ weekdaysOnly: e.target.checked })
                  }
                  className="size-4 accent-amber-600"
                />
                Weekdays only (Mon–Fri)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([0, 1] as const).map((k) => (
                  <label
                    key={k}
                    className="flex h-10 min-w-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 focus-within:border-stone-500"
                  >
                    <span className="font-body shrink-0 text-[11px] text-stone-500">
                      {k === 0 ? "Low +GH₵" : "High +GH₵"}
                    </span>
                    <input
                      inputMode="decimal"
                      value={String(busyNow.extra[k])}
                      disabled={!busyNow.on}
                      aria-label={
                        k === 0
                          ? "Extra on the low price"
                          : "Extra on the high price"
                      }
                      onChange={(e) => {
                        const n =
                          Number(e.target.value.replace(/[^0-9.]/g, "")) || 0;
                        const extra: [number, number] = [...busyNow.extra];
                        extra[k] = n;
                        setBusyField({ extra });
                      }}
                      className="font-display h-full w-full min-w-0 bg-transparent text-right text-sm font-bold text-stone-900 outline-none"
                    />
                  </label>
                ))}
              </div>
              {busyNow.on && busyNow.windows.length > 0 && (
                <p className="font-body rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                  {busyText(busyNow)}: GH₵ 45 – 55 becomes{" "}
                  <b>
                    {rangeText([45 + busyNow.extra[0], 55 + busyNow.extra[1]])}
                  </b>
                  .
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <h2 className="font-display flex items-center gap-2 text-base font-bold text-stone-900">
              <Calculator className="size-4 text-stone-400" /> Another pickup
            </h2>
            <p className="font-body mt-1 text-xs text-stone-500">
              When the pickup isn&apos;t {pickup}, the price is worked out by
              road distance from the prices above.
            </p>
            <div className="mt-3 grid gap-2">
              <label className="font-body text-xs text-stone-500">
                Pickup
                <select
                  id="calc-from"
                  value={from}
                  onChange={(e) => setCalcFrom(e.target.value)}
                  className={cn(select, "mt-1")}
                >
                  {places.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label className="font-body text-xs text-stone-500">
                Drop-off
                <select
                  id="calc-to"
                  value={to}
                  onChange={(e) => setCalcTo(e.target.value)}
                  className={cn(select, "mt-1")}
                >
                  {places.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-3 rounded-xl bg-stone-50 px-3 py-3 ring-1 ring-stone-200">
              <p className="font-display text-2xl font-bold text-stone-900">
                {calcRange ? rangeText(calcRange) : "No price yet"}
              </p>
              <p className="font-body mt-0.5 text-xs text-stone-500">
                {calcKm != null && `≈ ${calcKm} km by road. `}
                {from === pickup
                  ? "The price set above."
                  : townNoPrice
                    ? "Nearby towns need their own price above first."
                    : rule
                      ? `Rule: GH₵ ${rule.low.base} + ${rule.low.perKm} per km (low), GH₵ ${rule.high.base} + ${rule.high.perKm} per km (high), rounded to 5.`
                      : "Add some prices above first."}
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
            <p className="font-body mt-2 text-[11px] text-stone-500">
              Orders use this rule after you publish. Distances are approximate.
            </p>
          </section>
        </div>
      )}

      {data.publishedBy && (
        <p className="font-body text-xs text-stone-500">
          Last published {formatPlatformWhen(data.publishedAt!)} by{" "}
          {data.publishedBy}.
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:left-[var(--platform-sidebar-width,0px)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="font-body text-sm text-stone-600">
            <b className="font-semibold text-stone-900">
              {priced} of {total}
            </b>{" "}
            {cityName} places have a price.
            {unsaved
              ? " Draft not saved."
              : unpublished
                ? " Not published yet."
                : ""}
          </p>
          <div className="flex gap-2">
            {unsaved && (
              <button
                type="button"
                onClick={() => {
                  setDraft(toDraft(data.draft));
                  setBusyHours(data.busyDraft);
                  setEditing(new Set());
                }}
                className="font-display rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-bold text-stone-700"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null || !unsaved}
              onClick={() => void save(false)}
              className="font-display inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-800 disabled:opacity-50"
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
              disabled={busy !== null || !unpublished || pricedAll === 0}
              onClick={() => void save(true)}
              className="font-display inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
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
