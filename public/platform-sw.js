/* Parcela Orders: push notifications + app icon badge for the Platform
   Deliveries page. Scope is /platform/ only. It never caches pages or API
   calls; the dashboard always uses the network. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function setBadge(count) {
  try {
    if (typeof count !== "number") return;
    if (count > 0 && self.navigator.setAppBadge) await self.navigator.setAppBadge(count);
    else if (count <= 0 && self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
  } catch (_) {
    /* badges are not supported everywhere */
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: "Parcela", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "New delivery order";
  const options = {
    body: data.body || "Open Parcela to see the order.",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag || "parcela-delivery",
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200, 100, 200],
    data: { url: data.url || "/platform/deliveries", orderId: data.orderId || null },
  };
  // Open dashboards refresh their order list and notification bell straight away.
  const tellWindows = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((windows) => windows.forEach((w) => w.postMessage({ type: "parcela-refresh-deliveries" })));
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), setBadge(data.badge), tellWindows]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/platform/deliveries", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin + "/platform") && "focus" in client) {
          client.postMessage({ type: "parcela-refresh-deliveries" });
          const orderId = event.notification.data?.orderId;
          if (orderId && client.url.includes("/platform/deliveries")) {
            client.postMessage({ type: "parcela-open-order", orderId });
            return client.focus();
          }
          if ("navigate" in client && !client.url.includes("/platform/deliveries")) {
            return client.navigate(target).then((c) => c && c.focus());
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
