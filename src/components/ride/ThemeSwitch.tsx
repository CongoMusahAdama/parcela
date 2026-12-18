"use client";

import { useEffect, useState } from "react";
import { Moon, Smartphone, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { applyTheme, followPhone, getTheme, setTheme, type RideTheme } from "@/components/ride/theme";

const OPTIONS: { value: RideTheme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "Same as phone", Icon: Smartphone },
];

/** Small Light / Dark / Phone switch that sits on the splash photos. */
export function ThemeSwitch({ className }: { className?: string }) {
  const [theme, setLocal] = useState<RideTheme>("system");
  useEffect(() => setLocal(getTheme()), []);
  return (
    <div
      role="radiogroup"
      aria-label="App theme"
      className={cn("flex items-center gap-0.5 rounded-full bg-black/45 p-1 ring-1 ring-white/15 backdrop-blur", className)}
    >
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          onClick={() => {
            setTheme(value);
            setLocal(value);
          }}
          className={cn(
            "flex size-8 items-center justify-center rounded-full transition-colors",
            theme === value ? "bg-white text-black" : "text-white/80 hover:text-white",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

/** Applies the saved theme and follows the phone when the rider picked "Same as phone". */
export function ThemeWatcher() {
  useEffect(() => {
    applyTheme();
    return followPhone();
  }, []);
  return null;
}
