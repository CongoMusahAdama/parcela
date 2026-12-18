"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { TileLayer } from "react-leaflet";
import { currentMode } from "@/components/ride/theme";

/** Turns the light street map dark while keeping names readable. */
const DARK = "invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.92) saturate(0.55)";

const icon = (html: string, size: number) =>
  L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

/** The rider: a navigation arrow in a ring, with a soft pulse. */
export const RIDER_ICON = icon(
  `<span style="position:relative;display:block;width:46px;height:46px">
     <span style="position:absolute;inset:0;border-radius:50%;background:rgba(136,224,123,.25);animation:ride-pulse 2s ease-out infinite"></span>
     <span style="position:absolute;inset:8px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#88e07b;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,.5)">
       <svg width="14" height="14" viewBox="0 0 24 24" fill="#0e100f"><path d="M12 2l7 19-7-4-7 4z"/></svg>
     </span>
   </span>`,
  46,
);

/** Pickup (the shop): white pin with a shop sign. */
export const SHOP_ICON = L.divIcon({
  className: "",
  html: `<span style="position:relative;display:block;width:40px;height:50px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.45))">
     <svg width="40" height="50" viewBox="0 0 40 50" style="position:absolute;inset:0"><path d="M20 49s-16-15.6-16-28.5a16 16 0 0 1 32 0C36 33.4 20 49 20 49z" fill="#ffffff" stroke="#0e100f" stroke-width="2"/></svg>
     <span style="position:absolute;left:8px;top:8px;display:flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:50%;background:#0e100f"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/></svg></span>
   </span>`,
  iconSize: [40, 50],
  iconAnchor: [20, 49],
});

/** Drop-off (the customer): green pin with a house. */
export const DROP_ICON = L.divIcon({
  className: "",
  html: `<span style="position:relative;display:block;width:40px;height:50px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.45))">
     <svg width="40" height="50" viewBox="0 0 40 50" style="position:absolute;inset:0"><path d="M20 49s-16-15.6-16-28.5a16 16 0 0 1 32 0C36 33.4 20 49 20 49z" fill="#88e07b" stroke="#0e100f" stroke-width="2"/></svg>
     <span style="position:absolute;left:8px;top:8px;display:flex;width:24px;height:24px;align-items:center;justify-content:center;border-radius:50%;background:#0e100f"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#88e07b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg></span>
   </span>`,
  iconSize: [40, 50],
  iconAnchor: [20, 49],
});

/**
 * OpenStreetMap streets: dark in the dark theme, the normal light map in the
 * light theme. Every street and place name OpenStreetMap has is shown.
 */
export function DarkStreetTiles() {
  const layer = useRef<L.TileLayer | null>(null);
  useEffect(() => {
    const paint = () => {
      const box = layer.current?.getContainer();
      if (box) box.style.filter = currentMode() === "dark" ? DARK : "";
    };
    paint();
    window.addEventListener("ride-theme", paint);
    return () => window.removeEventListener("ride-theme", paint);
  }, []);
  return (
    <TileLayer
      ref={layer}
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      maxZoom={19}
      maxNativeZoom={19}
      crossOrigin
      eventHandlers={{
        add: (e) => {
          const box = (e.target as L.TileLayer).getContainer();
          if (box) box.style.filter = currentMode() === "dark" ? DARK : "";
        },
      }}
    />
  );
}

export const MAP_CREDIT = "© OpenStreetMap";
