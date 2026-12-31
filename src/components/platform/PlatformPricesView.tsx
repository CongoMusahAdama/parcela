"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Loader2, MapPin, Plus, Route, Save, Trash2 } from "lucide-react";
import { AREAS, CITIES, SIZES, estimate, type SizeId } from "@/components/home/PricingSection";
import { DEFAULT_PRICING, HOME_RANGE, routePrice, setPricing, withinAccraOf, type DeliveryPricing, type RoutePrice } from "@/lib/delivery-pricing";
import { fetchDeliveryPricingApi, saveDeliveryPricingApi } from "@/lib/platform-api";
import { showSuccessAlert, showValidationAlert } from "@/lib/sweetalert";
import { cn } from "@/lib/utils";

/** The "Inside Accra" row of the Accra prices. */
const WITHIN_ACCRA = "__within_accra";
const PLACES = [...AREAS.map((a) => a.name), ...CITIES.map((c) => c.name)];
const card = "rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5";
const input =
  "font-display h-10 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-sm font-bold text-stone-900 outline-none focus:border-stone-400 focus:bg-white";
const label = "font-display text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500";

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[^0-9.]/g, "")));

/** A price box that keeps what is typed and reports a number. */
function PriceBox({ value, onChange, placeholder, aria }: { value: number | null; onChange: (n: number | null) => void; placeholder?: string; aria: string }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => setText(value == null ? "" : String(value)), [value]);
  return (
    <label className="relative block">
      <span className="font-body pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-stone-400">GH₵</span>
      <input
        value={text}
        inputMode="decimal"
        placeholder={placeholder}
        aria-label={aria}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9.]/g, "");
          setText(t);
          onChange(num(t));
        }}
        className={cn(input, "pl-10")}
      />
    </label>
  );
}

/**
 * Delivery prices customers see on /book and the shop pages: the city grid by
 * distance and size, fixed prices for chosen routes, and prices from Accra.
 */
export function PlatformPricesView() {
  const [p, setP] = useState<DeliveryPricing | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tryFrom, setTryFrom] = useState("Market Circle");
  const [tryTo, setTryTo] = useState("Anaji");
  const [trySize, setTrySize] = useState<SizeId>("small");

  useEffect(() => {
    fetchDeliveryPricingApi()
      .then((x) => {
        setP(x);
        setSaved(JSON.stringify(x));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load prices."));
  }, []);

  const changed = p !== null && JSON.stringify(p) !== saved;
  const preview = useMemo(() => (p ? estimate(tryFrom, tryTo, trySize, p) : null), [p, tryFrom, tryTo, trySize]);

  if (error) return <main className="operator-portal-main"><p className="font-body rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p></main>;
  if (!p)
    return (
      <main className="operator-portal-main">
        <p className="font-body flex items-center gap-2 py-10 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Loading prices…
        </p>
      </main>
    );

  const set = (patch: Partial<DeliveryPricing>) => setP((x) => (x ? { ...x, ...patch } : x));
  const setGrid = (size: SizeId, band: number, v: number | null) =>
    setP((x) => {
      if (!x) return x;
      const row = [...x.grid[size]] as [number, number, number];
      row[band] = v ?? 0;
      return { ...x, grid: { ...x.grid, [size]: row } };
    });
  const setRoute = (i: number, patch: Partial<RoutePrice>) =>
    set({ routes: p.routes.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const bandLabels = [`Up to ${p.bandsKm[0]} km`, `${p.bandsKm[0]} to ${p.bandsKm[1]} km`, `Over ${p.bandsKm[1]} km`];

  async function save() {
    if (!p) return;
    const bad = p.routes.find((r) => !r.from || !r.to || r.from === r.to || (r.small == null && r.medium == null && r.large == null));
    if (bad) {
      await showValidationAlert({ title: "Check the route prices", text: "Each route needs two different places and at least one price." });
      return;
    }
    setSaving(true);
    try {
      const next = await saveDeliveryPricingApi(p);
      setP(next);
      setSaved(JSON.stringify(next));
      setPricing(next);
      await showSuccessAlert({ title: "Prices saved", text: "Customers see the new prices on the booking pages now. Orders already booked keep their price." });
    } catch (err) {
      await showValidationAlert({ title: "Could not save", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="operator-portal-main space-y-4 pb-24 sm:space-y-5">
      <div>
        <p className="font-display hidden text-[11px] font-bold uppercase tracking-[0.18em] text-stone-500 md:block">Delivery</p>
        <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-stone-900">Delivery prices</h1>
        <p className="font-body mt-1.5 max-w-2xl text-sm text-stone-600">
          The delivery fee customers see when they book on the website and on shop pages. A fixed route price
          comes first; otherwise the city grid by distance is used.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-4">
          {/* Route prices */}
          <section className={card}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
                <Route className="size-4 text-stone-400" /> Prices for chosen routes
              </h2>
              <button
                type="button"
                onClick={() => set({ routes: [...p.routes, { from: "", to: "", small: null, medium: null, large: null }] })}
                className="font-display inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="size-3.5" /> Add route
              </button>
            </div>
            <p className="font-body mt-1 text-xs text-stone-500">
              Same price both ways. Leave a size empty to use the city grid for it. You can type an area or a city.
            </p>
            <datalist id="price-places">
              {PLACES.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            {p.routes.length === 0 ? (
              <p className="font-body mt-3 rounded-xl bg-stone-50 px-3 py-4 text-center text-sm text-stone-500">
                No route prices yet. Every delivery uses the city grid.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {p.routes.map((r, i) => (
                  <li key={i} className="rounded-xl border border-stone-200 p-3">
                    <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                      <input list="price-places" value={r.from} onChange={(e) => setRoute(i, { from: e.target.value })} placeholder="From" aria-label="From" className={input} />
                      <ArrowRight className="size-4 text-stone-400" />
                      <input list="price-places" value={r.to} onChange={(e) => setRoute(i, { to: e.target.value })} placeholder="To" aria-label="To" className={input} />
                      <button
                        type="button"
                        onClick={() => set({ routes: p.routes.filter((_, j) => j !== i) })}
                        aria-label="Remove route"
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {SIZES.map((s) => (
                        <div key={s.id}>
                          <span className={label}>{s.label}</span>
                          <PriceBox value={r[s.id]} onChange={(v) => setRoute(i, { [s.id]: v })} placeholder="Grid" aria={`${s.label} price`} />
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* City grid */}
          <section className={card}>
            <h2 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
              <MapPin className="size-4 text-stone-400" /> Sekondi-Takoradi: price by distance
            </h2>
            <p className="font-body mt-1 text-xs text-stone-500">Only for places with no published zone price. The website shows GH₵ {HOME_RANGE[0]} to {HOME_RANGE[1]} for every area.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-sm">
              <div>
                <span className={label}>First band up to (km)</span>
                <input value={p.bandsKm[0]} inputMode="decimal" onChange={(e) => set({ bandsKm: [num(e.target.value) ?? 0, p.bandsKm[1]] })} className={input} />
              </div>
              <div>
                <span className={label}>Second band up to (km)</span>
                <input value={p.bandsKm[1]} inputMode="decimal" onChange={(e) => set({ bandsKm: [p.bandsKm[0], num(e.target.value) ?? 0] })} className={input} />
              </div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[460px] text-left">
                <thead>
                  <tr>
                    <th className={cn(label, "pb-2 pr-2")}>Size</th>
                    {bandLabels.map((b) => (
                      <th key={b} className={cn(label, "pb-2 pr-2")}>
                        {b}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SIZES.map((s) => (
                    <tr key={s.id}>
                      <td className="font-display py-1 pr-2 text-sm font-bold text-stone-800">{s.label}</td>
                      {[0, 1, 2].map((band) => (
                        <td key={band} className="py-1 pr-2">
                          <PriceBox value={p.grid[s.id][band]!} onChange={(v) => setGrid(s.id, band, v)} aria={`${s.label}, ${bandLabels[band]}`} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 sm:max-w-[200px]">
              <span className={label}>Most a city delivery costs</span>
              <PriceBox value={p.maxPrice} onChange={(v) => set({ maxPrice: v ?? 0 })} aria="Price cap" />
            </div>
          </section>

          {/* From Accra */}
          <section className={card}>
            <h2 className="font-display text-sm font-bold text-stone-900">Accra (standard parcel)</h2>
            <p className="font-body mt-1 text-xs text-stone-500">
              A price range. Places on the Zone prices page use those prices. Inside Accra is only for places not listed there. Leave a city empty to quote it on WhatsApp.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                { name: "Inside Accra", key: WITHIN_ACCRA as string | null },
                { name: "Accra → Sekondi-Takoradi", key: null as string | null },
                ...CITIES.filter((c) => c.name !== "Accra").map((c) => ({ name: `Accra → ${c.name}`, key: c.name })),
              ].map(({ name, key }) => {
                const range = key === WITHIN_ACCRA ? withinAccraOf(p) : key === null ? p.accraToHome : p.fromAccra[key];
                const update = (lo: number | null, hi: number | null) => {
                  if (key === WITHIN_ACCRA) return set({ withinAccra: [lo ?? hi ?? 0, hi ?? lo ?? 0] });
                  if (key === null) return set({ accraToHome: [lo ?? 0, hi ?? lo ?? 0] });
                  const next = { ...p.fromAccra };
                  if (lo == null && hi == null) delete next[key];
                  else next[key] = [lo ?? hi ?? 0, hi ?? lo ?? 0];
                  set({ fromAccra: next });
                };
                return (
                  <li key={name} className="flex items-center gap-2 rounded-xl border border-stone-200 p-2.5">
                    <span className="font-display min-w-0 flex-1 truncate text-sm font-bold text-stone-800">{name}</span>
                    <div className="w-24">
                      <PriceBox value={range?.[0] ?? null} onChange={(v) => update(v, range?.[1] ?? null)} placeholder="From" aria={`${name} lowest`} />
                    </div>
                    <span className="text-stone-400">–</span>
                    <div className="w-24">
                      <PriceBox value={range?.[1] ?? null} onChange={(v) => update(range?.[0] ?? null, v)} placeholder="To" aria={`${name} highest`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Try a price */}
        <aside className={cn(card, "lg:sticky lg:top-4")}>
          <h2 className="font-display text-sm font-bold text-stone-900">What a customer sees</h2>
          <div className="mt-3 space-y-2">
            <input list="price-places" value={tryFrom} onChange={(e) => setTryFrom(e.target.value)} aria-label="From" className={input} />
            <input list="price-places" value={tryTo} onChange={(e) => setTryTo(e.target.value)} aria-label="To" className={input} />
            <div className="flex gap-1.5">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setTrySize(s.id)}
                  className={cn(
                    "font-display flex-1 rounded-lg py-2 text-xs font-bold",
                    trySize === s.id ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 rounded-xl bg-[#133f3e] p-4 text-white">
            {preview ? (
              <>
                <p className="font-display text-3xl font-bold">
                  GH₵ {preview.low}
                  {preview.high > preview.low && ` – ${preview.high}`}
                </p>
                <p className="font-body mt-0.5 text-xs text-white/60">
                  {routePrice(p, tryFrom, tryTo, trySize) !== null ? "Route price" : preview.km !== null ? `About ${Math.round(preview.km)} km` : "From Accra"}
                </p>
              </>
            ) : (
              <p className="font-body text-sm text-white/75">No set price: customers are asked to WhatsApp for a quote.</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setP(DEFAULT_PRICING);
            }}
            className="font-body mt-3 text-xs text-stone-500 underline"
          >
            Reset to the starting prices
          </button>
        </aside>
      </div>

      {/* Save bar */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur transition-transform md:left-[var(--platform-sidebar-width,0px)]",
          changed ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <p className="font-body text-sm text-stone-600">You have unsaved price changes.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setP(JSON.parse(saved) as DeliveryPricing)} className="font-display rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-bold text-stone-700">
              Undo
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="font-display inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save prices
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
