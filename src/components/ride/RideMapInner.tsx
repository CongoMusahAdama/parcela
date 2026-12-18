"use client";

import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { DarkStreetTiles, DROP_ICON, MAP_CREDIT, RIDER_ICON, SHOP_ICON } from "@/components/ride/map-parts";
import { useRoute, type LatLng } from "@/components/ride/route";

export type { LatLng };

const RIDER = RIDER_ICON;
const SHOP = SHOP_ICON;
const DROP = DROP_ICON;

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
        style={{ background: "#1a1d1c" }}
      >
        <DarkStreetTiles />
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
      <span className="pointer-events-none absolute bottom-1.5 right-2 z-[500] text-[9px] text-white/45">{MAP_CREDIT}</span>
    </div>
  );
}
