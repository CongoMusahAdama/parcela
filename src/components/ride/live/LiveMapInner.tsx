"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { DarkStreetTiles, DROP_ICON, MAP_CREDIT, RIDER_ICON, SHOP_ICON } from "@/components/ride/map-parts";
import { useRoute, type LatLng, type Route } from "@/components/ride/route";

/**
 * Fits the trip on screen when it changes, when the rider's position is first
 * known, and when they tap re-centre. Otherwise it leaves pinch and drag alone.
 */
function Fit({ points, trip }: { points: LatLng[]; trip: string }) {
  const map = useMap();
  const latest = useRef(points);
  latest.current = points;
  useEffect(() => {
    const pts = latest.current;
    if (pts.length === 1) map.setView(pts[0], 16);
    else if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 17 });
  }, [map, trip]);
  return null;
}

/** While giving directions, keeps the rider in the middle of the map, close up. */
function Follow({ at }: { at: LatLng }) {
  const map = useMap();
  useEffect(() => {
    map.setView(at, Math.max(map.getZoom(), 17), { animate: true });
  }, [map, at]);
  return null;
}

/**
 * The live delivery map: street map, the road route to where the rider is going,
 * the shop, the customer and the rider's own position from their phone.
 */
export function LiveMapInner({
  rider,
  pickup,
  drop,
  leg,
  recenter,
  onRoute,
  follow = false,
}: {
  rider: LatLng | null;
  pickup: LatLng | null;
  drop: LatLng | null;
  leg: "pickup" | "drop";
  recenter: number;
  onRoute?: (route: Route) => void;
  /** Directions mode: follow the rider instead of showing the whole trip. */
  follow?: boolean;
}) {
  const target = leg === "pickup" ? pickup : drop;
  // From the rider when we know where they are, otherwise from the shop.
  const from = rider ?? (leg === "drop" ? pickup : null);
  const fallback: LatLng = target ?? pickup ?? drop ?? [4.9, -1.76];
  const route = useRoute(from ?? fallback, target ?? fallback);
  const nextLeg = useRoute(pickup ?? fallback, drop ?? fallback);
  const hasRoute = Boolean(from && target);

  useEffect(() => {
    if (hasRoute && route.metres) onRoute?.(route);
  }, [hasRoute, route, onRoute]);

  const points = useMemo(
    () => [rider, leg === "pickup" ? pickup : null, drop, leg === "drop" ? pickup : null].filter(Boolean) as LatLng[],
    [rider, pickup, drop, leg],
  );

  return (
    <div className="relative isolate z-0 size-full bg-r-card2">
      <MapContainer center={fallback} zoom={14} zoomControl={false} attributionControl={false} className="size-full" style={{ background: "#1a1d1c" }}>
        <DarkStreetTiles />
        {leg === "pickup" && pickup && drop && (
          <Polyline positions={nextLeg.line} pathOptions={{ color: "#88e07b", weight: 4, opacity: 0.3, dashArray: "2 8" }} />
        )}
        {hasRoute && (
          <>
            <Polyline positions={route.line} pathOptions={{ color: "#0e100f", weight: 9, opacity: 0.55 }} />
            <Polyline positions={route.line} pathOptions={{ color: "#88e07b", weight: 5 }} />
          </>
        )}
        {drop && <Marker position={drop} icon={DROP_ICON} />}
        {pickup && <Marker position={pickup} icon={SHOP_ICON} />}
        {rider && <Marker position={rider} icon={RIDER_ICON} />}
        {follow && rider && <Follow at={rider} />}
        {(!follow || !rider) && points.length > 0 && <Fit points={points} trip={`${leg}|${pickup}|${drop}|${rider ? 1 : 0}|${recenter}`} />}
      </MapContainer>
      <span className="pointer-events-none absolute bottom-1.5 right-2 z-[500] rounded bg-black/40 px-1 text-[9px] text-white/60">{MAP_CREDIT}</span>
    </div>
  );
}
