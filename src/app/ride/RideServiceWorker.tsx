"use client";

import { useEffect } from "react";

/** Registers the rider service worker so the app can be installed on a phone. */
export function RideServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/ride-sw.js", { scope: "/ride" }).catch(() => {});
  }, []);
  return null;
}
