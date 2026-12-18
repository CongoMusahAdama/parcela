"use client";

import { useEffect, useState } from "react";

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
