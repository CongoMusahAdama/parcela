"use client";

export type RideTheme = "dark" | "light" | "system";

const KEY = "parcela-ride-theme";

export function getTheme(): RideTheme {
  if (typeof window === "undefined") return "dark";
  const v = window.localStorage.getItem(KEY);
  return v === "light" || v === "system" ? v : "dark";
}

/** Light or dark, after working out "system" from the phone's setting. */
function resolve(theme: RideTheme): "dark" | "light" {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function applyTheme(theme: RideTheme = getTheme()) {
  const mode = resolve(theme);
  document.querySelectorAll<HTMLElement>(".ride-root").forEach((el) => (el.dataset.rideTheme = mode));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "light" ? "#f3f5f4" : "#0e100f");
}

export function setTheme(theme: RideTheme) {
  window.localStorage.setItem(KEY, theme);
  applyTheme(theme);
}

/** Runs before the page paints, so a light-theme rider never sees a dark flash. */
export const THEME_BOOT = `try{var t=localStorage.getItem("${KEY}");var l=t==="light"||(t==="system"&&matchMedia("(prefers-color-scheme: light)").matches);document.currentScript.parentElement.dataset.rideTheme=l?"light":"dark"}catch(e){}`;
