"use client";

import { apiFetch } from "@/lib/api-client";
import { riderToken } from "@/lib/rider-api";

/** Phone notifications for riders: new orders reach the lock screen. */

export type RiderPushState = "on" | "off" | "blocked" | "unsupported";

const authed = <T,>(path: string, init: RequestInit = {}) =>
  apiFetch<T>(path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${riderToken.get() ?? ""}` } });

function supported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function scope() {
  return location.hostname.startsWith("rider.") ? "/" : "/ride";
}

function keyBytes(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function riderPushState(): Promise<RiderPushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration(scope());
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Asks permission (when `ask`), subscribes this phone and saves it for this rider. */
export async function enableRiderPush(ask = true): Promise<RiderPushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission !== "granted") {
    if (!ask) return "off";
    const p = await Notification.requestPermission();
    if (p !== "granted") return p === "denied" ? "blocked" : "off";
  }
  const config = await authed<{ enabled: boolean; publicKey: string }>("/rider-app/me/push/config");
  if (!config.enabled || !config.publicKey) throw new Error("Phone alerts are not switched on at Parcela yet.");
  const reg =
    (await navigator.serviceWorker.getRegistration(scope())) ??
    (await navigator.serviceWorker.register("/ride-sw.js", { scope: scope() }));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.publicKey) });
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await authed("/rider-app/me/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, userAgent: navigator.userAgent.slice(0, 300) }),
  });
  return "on";
}
