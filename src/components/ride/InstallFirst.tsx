"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, Copy, Download, EllipsisVertical, Maximize2, Share, SquarePlus, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Device = "android" | "ios" | "ios-other" | "in-app" | "other";
type Gate = "checking" | "show" | "pass";

const SKIP_KEY = "parcela-rider-skip-install";

function detectDevice(): Device {
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|Snapchat|TikTok|Line\//i.test(ua)) return "in-app";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS/i.test(ua) || /Safari/i.test(ua) ? "ios" : "ios-other";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Phones only: on a computer the preview shows inside a phone frame. */
function isPhone() {
  return window.matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 820;
}

/**
 * Riders install the app before anything else: it opens full screen from the home
 * screen and can show order alerts. Phones that cannot install can still go on.
 */
export function InstallFirst({ children }: { children: React.ReactNode }) {
  const [gate, setGate] = useState<Gate>("checking");
  const [device, setDevice] = useState<Device>("other");
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDevice(detectDevice());
    const skipped = sessionStorage.getItem(SKIP_KEY) === "1";
    setGate(isInstalled() || !isPhone() || skipped ? "pass" : "show");

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (gate === "pass") return <>{children}</>;
  if (gate === "checking") return <div className="min-h-dvh bg-[#0e100f]" />;

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setPrompt(null);
  }

  function skip() {
    sessionStorage.setItem(SKIP_KEY, "1");
    setGate("pass");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      /* the link is shown on screen too */
    }
  }

  return (
    <div className="ride-keep-dark flex min-h-dvh flex-col bg-[#0e100f] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))] text-white">
      <div className="flex flex-1 flex-col items-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="size-20 rounded-[22px] shadow-[0_10px_40px_rgba(34,197,94,0.25)] ring-1 ring-white/10" />
        <p className="ride-brand mt-4 text-sm tracking-wide text-leaf">Parcela Rider</p>
        <h1 className="mt-2 text-[1.7rem] font-medium leading-tight">
          {installed ? "App installed" : "Install the app to get started"}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-white/60">
          {installed
            ? "Open Parcela Rider from your home screen to register or log in."
            : "Riders use the Parcela Rider app on their phone. It's free and takes a few seconds."}
        </p>

        {!installed && (
          <ul className="mt-7 w-full max-w-sm space-y-2.5 text-left">
            {[
              { icon: BellRing, text: "Order alerts, even when the app is closed" },
              { icon: Maximize2, text: "Opens full screen from your home screen" },
              { icon: Zap, text: "Fast and light on data" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-sm text-white/85">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-leaf/15 text-leaf">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        )}

        {installed && (
          <span className="mt-8 flex size-20 items-center justify-center rounded-full bg-leaf/15 text-leaf ring-8 ring-leaf/5">
            <Check className="size-9" />
          </span>
        )}

        {!installed && device === "ios" && (
          <ol className="mt-6 w-full max-w-sm space-y-2 rounded-2xl border border-white/10 p-4 text-left text-sm text-white/85">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-white/50">On iPhone</p>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">1</span>
              <span>
                Tap <Share className="mx-0.5 inline size-4 -translate-y-0.5 text-sky-400" /> <b className="font-medium">Share</b> in the browser bar
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">2</span>
              <span>
                Choose <SquarePlus className="mx-0.5 inline size-4 -translate-y-0.5" /> <b className="font-medium">Add to Home Screen</b>
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">3</span>
              <span>
                Tap <b className="font-medium">Add</b>, then open Parcela Rider from your home screen
              </span>
            </li>
          </ol>
        )}

        {!installed && device === "android" && !prompt && (
          <ol className="mt-6 w-full max-w-sm space-y-2 rounded-2xl border border-white/10 p-4 text-left text-sm text-white/85">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-white/50">On Android</p>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">1</span>
              <span>
                Tap <EllipsisVertical className="mx-0.5 inline size-4 -translate-y-0.5" /> the menu in Chrome
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">2</span>
              <span>
                Choose <b className="font-medium">Install app</b> or <b className="font-medium">Add to Home screen</b>
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs">3</span>
              <span>Open Parcela Rider from your home screen</span>
            </li>
          </ol>
        )}

        {!installed && (device === "in-app" || device === "ios-other") && (
          <div className="mt-6 w-full max-w-sm rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-left text-sm text-amber-100">
            {device === "in-app"
              ? "This app's browser can't install apps. Open this page in Chrome (Android) or Safari (iPhone)."
              : "Open this page in Safari to install the app."}
            <button
              type="button"
              onClick={() => void copyLink()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-medium text-white"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Link copied" : "Copy link"}
            </button>
          </div>
        )}
      </div>

      <div className="mx-auto mt-6 w-full max-w-sm space-y-3">
        {!installed && prompt && (
          <button
            type="button"
            onClick={() => void install()}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-base font-medium text-[#0e100f] active:scale-[0.99]"
          >
            <Download className="size-5" /> Install Parcela Rider
          </button>
        )}
        <button
          type="button"
          onClick={skip}
          className={cn("w-full py-2 text-center text-xs", installed ? "text-white/70 underline" : "text-white/40")}
        >
          {installed ? "Continue here instead" : "Can't install? Continue in the browser"}
        </button>
      </div>
    </div>
  );
}
