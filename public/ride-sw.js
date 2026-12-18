/* Parcela Rider: makes the rider app installable and shows push
   notifications. It never caches pages or API calls. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Always use the network; the handler is here so phones offer "Install".
self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: "Parcela", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration
      .showNotification(data.title || "Parcela", {
        body: data.body || "Open Parcela Rider.",
        icon: "/icons/icon-192.png?v=white",
        badge: "/icons/badge-96.png",
        tag: data.tag || "parcela-rider",
        data: { url: data.url || "/ride" },
      })
      .then(showIconCount),
  );
});

/** Put the number of unread notifications on the app icon. */
function showIconCount() {
  const nav = self.navigator;
  if (!nav || !nav.setAppBadge) return;
  return self.registration
    .getNotifications()
    .then((list) => (list.length ? nav.setAppBadge(list.length) : nav.clearAppBadge()))
    .catch(() => {});
}

self.addEventListener("notificationclose", () => showIconCount());

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  showIconCount();
  const url = (event.notification.data && event.notification.data.url) || "/ride";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.navigate(url).then((w) => (w || c).focus());
      return self.clients.openWindow(url);
    }),
  );
});
