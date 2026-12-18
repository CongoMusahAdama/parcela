"use client";

import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { useRoute, type LatLng } from "@/components/ride/route";

export type { LatLng };

const icon = (html: string, size: number) =>
  L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

const RIDER = icon(
  `<span style="position:relative;display:block;width:40px;height:40px">
     <span style="position:absolute;inset:0;border-radius:50%;background:rgba(136,224,123,.22);animation:ride-pulse 2s ease-out infinite"></span>
     <span style="position:absolute;inset:11px;border-radius:50%;background:#88e07b;border:3px solid #0e100f;box-shadow:0 0 0 2px #88e07b"></span>
   </span>`,
  40,
);
const SHOP = icon(
  `<span style="display:flex;width:38px;height:38px;align-items:center;justify-content:center;border-radius:12px;background:#f1f4f2;box-shadow:0 4px 14px rgba(0,0,0,.45)">
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0e100f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/></svg>
   </span>`,
  38,
);
const DROP = L.divIcon({
  className: "",
  html: `<svg width="34" height="42" viewBox="0 0 34 42"><path d="M17 41C17 41 3 26 3 16a14 14 0 0 1 28 0c0 10-14 25-14 25z" fill="#88e07b" stroke="#0e100f" stroke-width="2"/><circle cx="17" cy="16" r="5.5" fill="#0e100f"/></svg>`,
  iconSize: [34, 42],
  iconAnchor: [17, 41],
});

function Fit({ points, padding, insets }: { points: LatLng[]; padding: [number, number]; insets?: { top: number; bottom: number } }) {
  const map = useMap();
  useEffect(() => {
    const opts = insets
      ? { paddingTopLeft: [padding[0], insets.top] as [number, number], paddingBottomRight: [padding[0], insets.bottom] as [number, number], maxZoom: 17 }
      : { padding, maxZoom: 16 };
    map.fitBounds(L.latLngBounds(points), opts);
  }, [map, points, padding, insets]);
  return null;
}

/**
 * Dark street map for a delivery: the road route in green, the rider, the
 * shop and the customer. Not draggable; it only shows where to go.
 */
export function RideMapInner({
  rider,
  pickup,
  drop,
  leg,
  padding = [36, 36],
  navigate,
  insets,
}: {
  rider: LatLng;
  pickup: LatLng;
  drop: LatLng;
  /** "pickup": rider to the shop; "drop": shop to the customer. */
  leg: "pickup" | "drop";
  padding?: [number, number];
  /** Turn-by-turn mode: close in on the rider and the next stretch of road. */
  navigate?: boolean;
  /** Room to leave for panels drawn over the map, in pixels. */
  insets?: { top: number; bottom: number };
}) {
  const toShop = useRoute(rider, pickup).line;
  const toCustomer = useRoute(pickup, drop).line;
  const main = leg === "pickup" ? toShop : toCustomer;
  return (
    <div className="relative isolate z-0 size-full bg-[#0e100f]">
      <MapContainer
        center={pickup}
        zoom={14}
        zoomControl={false}
        attributionControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        keyboard={false}
        className="size-full"
        style={{ background: "#0e100f" }}
      >
        <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}" maxNativeZoom={16} />
        <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}" maxNativeZoom={16} />
        {leg === "pickup" && <Polyline positions={toCustomer} pathOptions={{ color: "#88e07b", weight: 4, opacity: 0.25, dashArray: "2 8" }} />}
        <Polyline positions={main} pathOptions={{ color: "#0e100f", weight: 9, opacity: 0.6 }} />
        <Polyline positions={main} pathOptions={{ color: "#88e07b", weight: 5 }} />
        <Marker position={drop} icon={DROP} />
        <Marker position={pickup} icon={SHOP} />
        <Marker position={rider} icon={RIDER} />
        <Fit
          points={navigate ? [rider, ...main.slice(0, Math.max(2, Math.ceil(main.length / 3)))] : leg === "pickup" ? [rider, pickup, drop] : [pickup, drop, rider]}
          padding={padding}
          insets={insets}
        />
      </MapContainer>
      <span className="pointer-events-none absolute bottom-1.5 right-2 z-[500] text-[9px] text-white/35">Esri, HERE, Garmin, © OpenStreetMap</span>
    </div>
  );
}
