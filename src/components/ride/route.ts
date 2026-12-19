"use client";

import { useEffect, useRef, useState } from "react";

export type LatLng = [number, number];

/** One turn of the directions. */
export type Step = { type: string; modifier: string; street: string; metres: number; at: LatLng };
export type Route = { line: LatLng[]; steps: Step[]; metres: number; seconds: number };

/** Road routes already looked up, so moving between screens doesn't refetch. */
const routes = new Map<string, Route>();

/** The road route between two points (OSRM), or a straight line if that fails. */
export function useRoute(from: LatLng, to: LatLng): Route {
  const key = `${from.join()}>${to.join()}`;
  const [route, setRoute] = useState<Route>(routes.get(key) ?? { line: [from, to], steps: [], metres: 0, seconds: 0 });
  useEffect(() => {
    if (routes.has(key)) return setRoute(routes.get(key)!);
    let live = true;
    fetch(`https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`)
      .then((r) => r.json())
      .then((j) => {
        const best = j?.routes?.[0];
        const coords: [number, number][] | undefined = best?.geometry?.coordinates;
        if (!coords?.length) return;
        const found: Route = {
          line: coords.map(([lng, lat]) => [lat, lng] as LatLng),
          steps: (best.legs?.[0]?.steps ?? []).map((st: { maneuver: { type: string; modifier?: string; location: [number, number] }; name: string; distance: number }) => ({
            at: [st.maneuver.location[1], st.maneuver.location[0]] as LatLng,
            type: st.maneuver.type,
            modifier: st.maneuver.modifier ?? "",
            street: st.name,
            metres: st.distance,
          })),
          metres: best.distance,
          seconds: best.duration,
        };
        routes.set(key, found);
        if (live) setRoute(found);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, from, to]);
  return route;
}

/** Metres between two points. */
export function metresBetween(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Speak a direction aloud, like a ride app. Quietly does nothing where speech isn't supported. */
export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = synth.getVoices().find((v) => /en[-_](GB|GH|NG)/i.test(v.lang)) ?? synth.getVoices().find((v) => v.lang.startsWith("en"));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-GB";
  u.rate = 1;
  synth.speak(u);
}

const VOICE_KEY = "parcela-voice";

/** Whether the rider wants spoken guidance (on unless they turned it off). */
export function voiceOn() {
  return typeof window !== "undefined" && window.localStorage.getItem(VOICE_KEY) !== "off";
}

export function setVoiceOn(on: boolean) {
  window.localStorage.setItem(VOICE_KEY, on ? "on" : "off");
  if (!on) window.speechSynthesis?.cancel();
}

/** Say something to the rider, unless they turned the voice off. */
export function announce(text: string) {
  if (voiceOn()) speak(text);
}

/** Money as it should be spoken: "27 cedis 50". */
export function spokenMoney(n: number) {
  const whole = Math.floor(n);
  const pesewas = Math.round((n - whole) * 100);
  return pesewas ? `${whole} cedis ${pesewas}` : `${whole} cedis`;
}

/** Compass direction from a to b, in degrees (0 = north). */
export function bearingBetween(a: LatLng, b: LatLng) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * The closest point on a route line to where the rider is, how far off it they
 * are, and which way the road goes there.
 */
export function snapToLine(p: LatLng, line: LatLng[]) {
  if (line.length < 2) return null;
  // Flat metres around the rider: good enough over a few kilometres.
  const kx = 111_320 * Math.cos((p[0] * Math.PI) / 180);
  const ky = 110_540;
  let best = { at: line[0], metres: Infinity, index: 0, heading: 0 };
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const ax = (a[1] - p[1]) * kx;
    const ay = (a[0] - p[0]) * ky;
    const dx = (b[1] - a[1]) * kx;
    const dy = (b[0] - a[0]) * ky;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const d = Math.hypot(cx, cy);
    if (d < best.metres) {
      best = { at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], metres: d, index: i, heading: bearingBetween(a, b) };
    }
  }
  return best;
}

/**
 * The road route for a trip that stays put while the rider follows it, and is
 * only looked up again when they leave it (wrong turn) or the trip changes.
 * Looking it up from every GPS reading made the line jump and loop.
 */
export function useTripRoute(rider: LatLng | null, start: LatLng | null, target: LatLng | null): Route {
  const [origin, setOrigin] = useState<LatLng | null>(rider ?? start);
  const fallback: LatLng = target ?? start ?? [4.9, -1.76];
  const route = useRoute(origin ?? fallback, target ?? fallback);
  const lastLookup = useRef(0);
  const targetKey = target?.join() ?? "";

  // A new destination: route again from where the rider is now.
  useEffect(() => {
    setOrigin(rider ?? start);
    lastLookup.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  useEffect(() => {
    if (!rider) return;
    if (!origin) return setOrigin(rider);
    // Off the route by more than 60 m (or no road route yet): look it up again, at most every 15 s.
    const snap = snapToLine(rider, route.line);
    const off = !route.steps.length || !snap || snap.metres > 60;
    if (off && Date.now() - lastLookup.current > 15_000 && metresBetween(rider, origin) > 25) {
      lastLookup.current = Date.now();
      setOrigin(rider);
    }
  }, [rider, origin, route]);

  return route;
}
