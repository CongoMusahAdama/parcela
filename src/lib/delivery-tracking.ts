import { apiFetch } from "@/lib/api-client";
import type { DeliveryStatus } from "@/lib/platform-api";

export const DELIVERY_TRACK_PATH = "/d";

export type PublicDeliveryTrack = {
  reference: string;
  status: DeliveryStatus;
  /** false: the shop hasn't packed the order and sent it to Parcela yet. */
  sentToParcela?: boolean;
  city: string;
  businessName: string;
  customerFirstName: string;
  pickupArea: string;
  dropoffArea: string;
  item: string;
  size: "small" | "medium" | "large";
  riderFirstName: string | null;
  /** What the customer pays in total (goods + delivery for "one payment" shops). */
  price?: number | null;
  /** Goods money included in price, when Parcela collects it for the shop. */
  goodsAmount?: number | null;
  paid?: boolean;
  payChoice?: "online" | "on-delivery" | null;
  /** The customer paid the shop for goods + delivery: nothing to pay at the door. */
  paidToBusiness?: boolean;
  payLink?: string | null;
  timeline: { status: DeliveryStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
};

/** PD-7K3QX2, pd7k3qx2, " PD 7K3QX2 " → PD-7K3QX2; anything else → null. */
export function normalizeDeliveryCode(input: string): string | null {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const match = /^PD([A-Z0-9]{6})$/.exec(compact);
  return match ? `PD-${match[1]}` : null;
}

export function fetchDeliveryTrack(code: string) {
  return apiFetch<PublicDeliveryTrack>(`/deliveries/track/${encodeURIComponent(code)}`);
}

export type PublicDeliveryRating = {
  reference: string;
  businessName: string;
  riderFirstName: string | null;
  rated: boolean;
  stars: number | null;
};

export function fetchDeliveryRating(token: string) {
  return apiFetch<PublicDeliveryRating>(`/deliveries/rate/${encodeURIComponent(token)}`);
}

export function sendDeliveryRating(
  token: string,
  body: { stars: number; comment?: string; problem?: string },
) {
  return apiFetch<{ ok: true }>(`/deliveries/rate/${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The business's "Packed" page (/packed/TOKEN), from the link in its order SMS. */
export type PackingOrder = {
  orderId: string;
  reference: string;
  businessName: string;
  customerFirstName: string;
  dropoffArea: string;
  item: string;
  size: "small" | "medium" | "large";
  status: "new" | "confirmed" | "picked_up" | "delivered" | "cancelled";
  packedAt: string | null;
  riderFirstName: string | null;
  /** at-pickup: the business brings it to Parcela's pickup point; packed: a rider collects from the business. */
  holdFor?: "packed" | "at-pickup";
  arrivedAt?: string | null;
  pickupPoint?: { area: string; address: string; phone: string } | null;
  paidToBusiness?: boolean;
};

export function fetchPackingOrder(token: string) {
  return apiFetch<PackingOrder>(`/deliveries/packed/${encodeURIComponent(token)}`);
}

/** "Packed, call rider": riders are alerted now. */
export function markOrderPacked(token: string) {
  return apiFetch<PackingOrder>(`/deliveries/packed/${encodeURIComponent(token)}`, { method: "POST" });
}
