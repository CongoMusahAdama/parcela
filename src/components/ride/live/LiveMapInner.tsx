"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type LngLatLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Navigation } from "lucide-react";

import { currentMode } from "@/components/ride/theme";
import { bearingBetween, metresBetween, snapToLine, useRoute, useTripRoute, type LatLng, type Route } from "@/components/ride/route";

/** Free vector street maps (OpenFreeMap): smooth zoom and turning, like the big ride apps. */
const STYLE = {
  dark: "https://tiles.openfreemap.org/styles/dark",
  light: "https://tiles.openfreemap.org/styles/liberty",
} as const;

const COLORS = {
  dark: { line: "#88e07b", casing: "#0e100f", ahead: "#88e07b" },
  light: { line: "#1f9d55", casing: "#ffffff", ahead: "#1f9d55" },
} as const;

const toLngLat = (p: LatLng): [number, number] => [p[1], p[0]];
const lineData = (line: LatLng[]): GeoJSON.Feature<GeoJSON.LineString> => ({
  type: "Feature",
  properties: {},
  geometry: { type: "LineString", coordinates: line.length > 1 ? line.map(toLngLat) : [] },
});

function pin(fill: string, stroke: string, inner: string) {
  const el = document.createElement("div");
  el.innerHTML = `<span style="position:relative;display:block;width:40px;height:50px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.45))">
     <svg width="40" height="50" viewBox="0 0 40 50" style="position:absolute;inset:0"><path d="M20 49s-16-15.6-16-28.5a16 16 0 0 1 32 0C36 33.4 20 49 20 49z" fill="${fill}" stroke="#0e100f" stroke-width="2"/></svg>
     <span style="position:absolute;left:8px;top:8px;display:flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:50%;background:#0e100f"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></span>
   </span>`;
  return el;
}
const shopPin = () => pin("#ffffff", "#ffffff", '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>');
const dropPin = () => pin("#88e07b", "#88e07b", '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>');

/** The rider: a pointed arrow that turns with the road, with a soft pulse under it. */
function riderDot() {
  const el = document.createElement("div");
  el.innerHTML = `<span style="position:relative;display:block;width:52px;height:52px">
     <span style="position:absolute;inset:0;border-radius:50%;background:rgba(136,224,123,.25);animation:ride-pulse 2s ease-out infinite"></span>
     <span style="position:absolute;inset:9px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#88e07b;border:3px solid #ffffff;box-shadow:0 3px 12px rgba(0,0,0,.45)">
       <svg width="16" height="16" viewBox="0 0 24 24" fill="#0e100f"><path d="M12 2l7 19-7-4-7 4z"/></svg>
     </span>
   </span>`;
  return el;
}

/** Slides a marker from where it is to a new point, so the rider glides instead of jumping. */
function glide(marker: maplibregl.Marker, to: LatLng, ms: number, frame: { id: number }) {
  cancelAnimationFrame(frame.id);
  const from = marker.getLngLat();
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    marker.setLngLat([from.lng + (to[1] - from.lng) * t, from.lat + (to[0] - from.lat) * t]);
    if (t < 1) frame.id = requestAnimationFrame(step);
  };
  frame.id = requestAnimationFrame(step);
}

/**
 * The live delivery map: the road route to where the rider is going, the shop,
 * the customer and the rider. In directions mode the map tilts, turns with the
 * road and glides along behind the rider.
 */
export function LiveMapInner({
  rider,
  pickup,
  drop,
  leg,
  recenter,
  onRoute,
  follow = false,
  route: given,
}: {
  rider: LatLng | null;
  pickup: LatLng | null;
  drop: LatLng | null;
  leg: "pickup" | "drop";
  recenter: number;
  onRoute?: (route: Route) => void;
  /** Directions mode: follow the rider instead of showing the whole trip. */
  follow?: boolean;
  /** The route, when the screen already has it (directions). */
  route?: Route;
}) {
  const target = leg === "pickup" ? pickup : drop;
  const own = useTripRoute(rider, leg === "drop" ? pickup : null, target);
  const route = given ?? own;
  const fallback: LatLng = target ?? pickup ?? drop ?? [4.9, -1.76];
  const nextLeg = useRoute(pickup ?? fallback, drop ?? fallback);
  const from = rider ?? (leg === "drop" ? pickup : null);
  const hasRoute = Boolean(from && target && route.line.length > 1);

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(0);
  const [failed, setFailed] = useState(false);
  const [following, setFollowing] = useState(true);
  const markers = useRef<{ rider?: maplibregl.Marker; shop?: maplibregl.Marker; drop?: maplibregl.Marker }>({});
  const frame = useRef({ id: 0 });
  const heading = useRef(0);
  const lastRider = useRef<LatLng | null>(null);

  useEffect(() => {
    if (hasRoute && route.metres) onRoute?.(route);
  }, [hasRoute, route, onRoute]);

  // Where the rider is shown: on the road when they're close to it (GPS wobbles off it).
  const snap = useMemo(() => (rider && hasRoute ? snapToLine(rider, route.line) : null), [rider, hasRoute, route.line]);
  const shownAt: LatLng | null = rider ? (follow && snap && snap.metres < 40 ? snap.at : rider) : null;

  // The part of the route still ahead (directions), or all of it.
  const ahead = useMemo(() => {
    if (!hasRoute) return [];
    if (follow && snap && snap.metres < 40) return [snap.at, ...route.line.slice(snap.index + 1)];
    return route.line;
  }, [hasRoute, follow, snap, route.line]);
  const showPreview = leg === "pickup" && Boolean(pickup && drop);
  const preview = useMemo(() => (showPreview ? nextLeg.line : []), [showPreview, nextLeg.line]);

  const data = useRef({ ahead, preview });
  data.current = { ahead, preview };

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    const anim = frame.current;
    let m: maplibregl.Map;
    try {
      m = new maplibregl.Map({
        container: box.current,
        style: STYLE[currentMode()],
        center: toLngLat(fallback),
        zoom: 13.5,
        attributionControl: false,
        dragRotate: follow,
        touchPitch: follow,
        pitchWithRotate: follow,
        fadeDuration: 150,
      });
    } catch {
      setFailed(true);
      return;
    }
    if (!follow) m.touchZoomRotate.disableRotation();
    map.current = m;

    const addLayers = () => {
      const mode = currentMode();
      const c = COLORS[mode];
      if (!m.getSource("preview")) m.addSource("preview", { type: "geojson", data: lineData(data.current.preview) });
      if (!m.getSource("route")) m.addSource("route", { type: "geojson", data: lineData(data.current.ahead) });
      const round = { "line-join": "round", "line-cap": "round" } as const;
      if (!m.getLayer("preview")) {
        m.addLayer({ id: "preview", type: "line", source: "preview", layout: round, paint: { "line-color": c.ahead, "line-width": 4, "line-opacity": 0.45, "line-dasharray": [0.6, 2] } });
      }
      if (!m.getLayer("route-casing")) {
        m.addLayer({ id: "route-casing", type: "line", source: "route", layout: round, paint: { "line-color": c.casing, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 7, 17, 14], "line-opacity": 0.6 } });
      }
      if (!m.getLayer("route")) {
        m.addLayer({ id: "route", type: "line", source: "route", layout: round, paint: { "line-color": c.line, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4, 17, 9] } });
      }
      setReady((n) => n + 1);
    };
    m.on("style.load", addLayers);

    // The rider moved the map by hand: stop following until they tap re-centre.
    const userMoved = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollowing(false);
    };
    m.on("dragstart", userMoved);
    m.on("zoomstart", userMoved);
    m.on("rotatestart", userMoved);

    const theme = () => m.setStyle(STYLE[currentMode()]);
    window.addEventListener("ride-theme", theme);
    return () => {
      window.removeEventListener("ride-theme", theme);
      cancelAnimationFrame(anim.id);
      m.remove();
      map.current = null;
      markers.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Route lines.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource("route") as GeoJSONSource | undefined)?.setData(lineData(ahead));
    (m.getSource("preview") as GeoJSONSource | undefined)?.setData(lineData(preview));
  }, [ready, ahead, preview]);

  // Shop and customer pins.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const place = (key: "shop" | "drop", at: LatLng | null, make: () => HTMLElement) => {
      const cur = markers.current[key];
      if (!at) {
        cur?.remove();
        delete markers.current[key];
      } else if (cur) cur.setLngLat(toLngLat(at));
      else markers.current[key] = new maplibregl.Marker({ element: make(), anchor: "bottom" }).setLngLat(toLngLat(at)).addTo(m);
    };
    place("drop", drop, dropPin);
    place("shop", pickup, shopPin);
  }, [pickup, drop, ready]);

  // The rider: glide to the new spot, turn with the road, and (directions) move the camera with them.
  useEffect(() => {
    const m = map.current;
    if (!m || !shownAt) return;
    const prev = lastRider.current;
    if (snap && snap.metres < 40) heading.current = snap.heading;
    else if (prev && metresBetween(prev, shownAt) > 4) heading.current = bearingBetween(prev, shownAt);
    lastRider.current = shownAt;

    let marker = markers.current.rider;
    if (!marker) {
      marker = new maplibregl.Marker({ element: riderDot(), rotationAlignment: "map", pitchAlignment: "map" }).setLngLat(toLngLat(shownAt)).addTo(m);
      markers.current.rider = marker;
    } else glide(marker, shownAt, 900, frame.current);
    marker.setRotation(heading.current);

    if (follow && following) {
      m.easeTo({
        center: toLngLat(shownAt) as LngLatLike,
        bearing: heading.current,
        pitch: 55,
        zoom: Math.max(m.getZoom(), 16.8),
        padding: { top: 170, bottom: 300, left: 0, right: 0 },
        duration: prev ? 950 : 1200,
        easing: (t) => t,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownAt?.[0], shownAt?.[1], follow, following, ready]);

  // Overview: fit the whole trip, with a smooth fly, when it changes or on re-centre.
  const points = useMemo(
    () => [rider, leg === "pickup" ? pickup : null, drop, leg === "drop" ? pickup : null].filter(Boolean) as LatLng[],
    [rider, pickup, drop, leg],
  );
  const tripKey = `${leg}|${pickup}|${drop}|${rider ? 1 : 0}|${recenter}`;
  const fitted = useRef(false);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || (follow && rider) || points.length === 0) return;
    const duration = fitted.current ? 900 : 0;
    fitted.current = true;
    if (points.length === 1) m.flyTo({ center: toLngLat(points[0]), zoom: 15.5, pitch: 0, bearing: 0, duration });
    else {
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((p) => bounds.extend(toLngLat(p)));
      m.fitBounds(bounds, { padding: 48, maxZoom: 16.5, pitch: 0, bearing: 0, duration });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, ready]);

  return (
    <div className="relative isolate z-0 size-full bg-r-card2">
      <div ref={box} className="size-full" />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-r-fg/60">
          The map can&apos;t load on this phone. Use Google Maps for directions.
        </p>
      )}
      {follow && !following && (
        <button
          type="button"
          onClick={() => setFollowing(true)}
          className="absolute bottom-[calc(16.5rem+env(safe-area-inset-bottom))] left-1/2 z-[600] flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-r-card px-4 text-sm font-semibold text-r-fg shadow-[0_6px_20px_rgb(0_0_0/0.4)] ring-1 ring-white/[0.08]"
        >
          <Navigation className="size-4 text-leaf" /> Re-centre
        </button>
      )}
      <span className="pointer-events-none absolute bottom-1.5 right-2 z-[500] rounded bg-black/40 px-1 text-[9px] text-white/60">
        © OpenFreeMap · OpenStreetMap
      </span>
    </div>
  );
}
