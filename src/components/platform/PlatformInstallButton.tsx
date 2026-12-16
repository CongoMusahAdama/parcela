"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { isStandaloneApp } from "@/lib/platform-push";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** Installs the admin app (not the station counter app). Hidden when the browser can't install it. */
export function PlatformInstallButton() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandaloneApp()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installEvent) return null;

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    // A prompt can only be used once; the browser sends a new one if they dismiss it.
    setInstallEvent(null);
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="font-display mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50"
    >
      <Download className="size-4" />
      Install Parcela Admin
    </button>
  );
}
