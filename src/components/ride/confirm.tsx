"use client";

import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Camera, Image as ImageIcon, LogOut } from "lucide-react";

type Options = { title: string; text: string; confirm: string; cancel?: string };

/**
 * A rider-app "are you sure?" pop-up, in the app's own style.
 * Resolves true when the rider confirms.
 */
export function confirmRide(options: Options): Promise<boolean> {
  return new Promise((resolve) => {
    // Mount inside the app so it follows the light/dark theme.
    const host = document.createElement("div");
    (document.querySelector(".ride-root") ?? document.body).appendChild(host);
    const root = createRoot(host);
    const done = (ok: boolean) => {
      resolve(ok);
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 200);
    };
    root.render(<Dialog {...options} onDone={done} />);
  });
}

function Dialog({ title, text, confirm, cancel = "Cancel", onDone }: Options & { onDone: (ok: boolean) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpen(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function close(ok: boolean) {
    setOpen(false);
    onDone(ok);
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <div
        className={`absolute inset-0 bg-black/60 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
        onClick={() => close(false)}
      />
      <div
        role="alertdialog"
        aria-label={title}
        className={`relative w-full max-w-sm rounded-[28px] bg-r-card p-6 text-center text-r-fg shadow-2xl transition duration-200 ${open ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
          <LogOut className="size-6" />
        </span>
        <h2 className="font-display mt-4 text-xl font-semibold">{title}</h2>
        <p className="mt-2 text-[15px] text-r-fg/60">{text}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => close(false)}
            className="h-12 rounded-full text-[15px] font-semibold text-r-fg ring-1 ring-r-fg/15"
          >
            {cancel}
          </button>
          <button type="button" onClick={() => close(true)} className="h-12 rounded-full bg-rose-500 text-[15px] font-semibold text-white">
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Lets the rider choose where a photo comes from: the camera, or a photo already
 * on the phone (gallery or files). Resolves with the file, or null if they close it.
 */
export function choosePhoto(options: { title?: string; camera?: "user" | "environment" } = {}): Promise<File | null> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    (document.querySelector(".ride-root") ?? document.body).appendChild(host);
    const root = createRoot(host);
    const done = (file: File | null) => {
      resolve(file);
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 250);
    };
    root.render(<PhotoSheet title={options.title ?? "Add a photo"} camera={options.camera ?? "environment"} onDone={done} />);
  });
}

function PhotoSheet({ title, camera, onDone }: { title: string; camera: "user" | "environment"; onDone: (file: File | null) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(id);
  }, []);
  function close(file: File | null) {
    setOpen(false);
    onDone(file);
  }
  const option =
    "flex h-16 w-full cursor-pointer items-center gap-4 rounded-2xl bg-r-fg/[0.06] px-4 text-left text-[16px] font-semibold active:scale-[0.99]";
  return (
    <div className="fixed inset-0 z-[100] flex flex-col justify-end">
      <div className={`absolute inset-0 bg-black/60 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`} onClick={() => close(null)} />
      <div
        role="dialog"
        aria-label={title}
        className={`relative mx-auto w-full max-w-md rounded-t-[28px] bg-r-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 text-r-fg transition-transform duration-300 ease-out ${open ? "translate-y-0" : "translate-y-full"}`}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-r-fg/15" />
        <h2 className="font-display mb-4 px-1 text-xl font-semibold">{title}</h2>
        <div className="space-y-2.5">
          <label className={option}>
            <span className="flex size-10 items-center justify-center rounded-full bg-leaf text-r-onleaf">
              <Camera className="size-5" />
            </span>
            Take a photo
            <input type="file" accept="image/*" capture={camera} className="hidden" onChange={(e) => close(e.target.files?.[0] ?? null)} />
          </label>
          <label className={option}>
            <span className="flex size-10 items-center justify-center rounded-full bg-sky-500 text-white">
              <ImageIcon className="size-5" />
            </span>
            Choose from gallery
            <input type="file" accept="image/*" className="hidden" onChange={(e) => close(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        <button type="button" onClick={() => close(null)} className="mt-3 h-12 w-full rounded-full text-[15px] font-semibold text-r-fg/60">
          Cancel
        </button>
      </div>
    </div>
  );
}
