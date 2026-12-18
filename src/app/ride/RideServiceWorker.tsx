"use client";

import { useEffect } from "react";

/** Registers the rider service worker so the app can be installed on a phone. */
export function RideServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // On rider.useparcela.com the app is at "/", on the main site under /ride.
    const scope = location.hostname.startsWith("rider.") ? "/" : "/ride";
    navigator.serviceWorker.register("/ride-sw.js", { scope }).catch(() => {});
  }, []);
  return null;
}
