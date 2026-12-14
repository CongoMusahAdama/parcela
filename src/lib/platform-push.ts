import {
  fetchDeliveryPushConfigApi,
  subscribeDeliveryPushApi,
  unsubscribeDeliveryPushApi,
} from "@/lib/platform-api";

/** Service worker for the installable "Parcela Orders" app (push + badge). */
export const PLATFORM_SW_PATH = "/platform-sw.js";

/** Window event the header bell sends so the Deliveries page opens an order. */
export const OPEN_ORDER_EVENT = "parcela:open-order";
const PLATFORM_SW_SCOPE = "/platform/";

export type PushState = "unsupported" | "needs-install" | "blocked" | "off" | "on";

export function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function registerPlatformServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(PLATFORM_SW_PATH, { scope: PLATFORM_SW_SCOPE });
  } catch {
    return null;
  }
}

/** Current state of alerts on this device. */
export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) {
    // iPhone only allows web push once the app is added to the Home Screen.
    return isIos() && !isStandaloneApp() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration(PLATFORM_SW_SCOPE);
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Asks permission, subscribes this device and saves it on the API. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";

  const config = await fetchDeliveryPushConfigApi();
  if (!config.enabled || !config.publicKey) {
    throw new Error("Push is not set up on the server yet (VAPID keys missing).");
  }
  const reg = (await registerPlatformServiceWorker()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey),
    });
  }
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await subscribeDeliveryPushApi({
    endpoint: json.endpoint,
    keys: json.keys,
    userAgent: navigator.userAgent.slice(0, 300),
  });
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration(PLATFORM_SW_SCOPE);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await unsubscribeDeliveryPushApi(sub.endpoint).catch(() => undefined);
    await sub.unsubscribe();
  }
  return "off";
}

/** Number on the app icon (installed app); clears at zero. */
export function setAppBadge(count: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0) void nav.setAppBadge?.(count).catch(() => undefined);
    else void nav.clearAppBadge?.().catch(() => undefined);
  } catch {
    /* not supported */
  }
}
