import { splitPlace } from "@/lib/city-places";
import { areaName, type ParcelaLocation } from "@/lib/locations";
import type { DeliveryBusinessRow } from "@/lib/platform-api";

/** Parcela's own pickup point this business brings parcels to, or null when a rider collects from the shop. */
export function parcelaPickupFor(
  b: Pick<DeliveryBusinessRow, "riderCall" | "area" | "pickupPoints">,
  locations: ParcelaLocation[],
): ParcelaLocation | null {
  if ((b.riderCall ?? "at-pickup") !== "at-pickup") return null;
  const { city } = splitPlace(b.pickupPoints?.[0]?.area ?? b.area);
  return locations.find((l) => l.city === city) ?? null;
}

/** "Parcela pickup point, Kaneshie, Accra", with the address when we have one. */
export const pickupName = (l: ParcelaLocation) =>
  ["Parcela pickup point", l.address.trim(), areaName(l), l.city].filter(Boolean).join(", ");
