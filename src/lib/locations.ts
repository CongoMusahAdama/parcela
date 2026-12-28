import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

/** One of Parcela's pickup points. The team edits them on the Zone prices page. */
export type ParcelaLocation = {
  city: string;
  area: string;
  address: string;
  phone: string;
};

/** Shown until the live details load, or if they can't. Keep in step with CITY_PICKUP in the API. */
export const DEFAULT_LOCATIONS: ParcelaLocation[] = [
  { city: "Sekondi-Takoradi", area: "Anaji", address: "", phone: "" },
  { city: "Accra", area: "Kaneshie", address: "", phone: "" },
];

/** "Kaneshie, Accra" -> "Kaneshie": the city is shown beside it. */
export const areaName = (l: ParcelaLocation) =>
  l.area.toLowerCase().endsWith(`, ${l.city.toLowerCase()}`)
    ? l.area.slice(0, -(l.city.length + 2))
    : l.area;

export const mapsLink = (l: ParcelaLocation) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.address, areaName(l), l.city, "Ghana"].filter(Boolean).join(", "))}`;

export async function fetchLocations(): Promise<ParcelaLocation[]> {
  const rows = await apiFetch<ParcelaLocation[]>("/deliveries/locations").catch(
    () => null,
  );
  if (!Array.isArray(rows) || !rows.length) return DEFAULT_LOCATIONS;
  // Our home city first.
  return [...rows].sort(
    (a, b) =>
      Number(b.city === "Sekondi-Takoradi") -
      Number(a.city === "Sekondi-Takoradi"),
  );
}

export function useLocations(): ParcelaLocation[] {
  const [rows, setRows] = useState(DEFAULT_LOCATIONS);
  useEffect(() => {
    let open = true;
    void fetchLocations().then((r) => open && setRows(r));
    return () => {
      open = false;
    };
  }, []);
  return rows;
}
