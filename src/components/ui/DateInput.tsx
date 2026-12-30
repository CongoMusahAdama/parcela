"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

/** "2026-12-25" -> "25/12/2026" */
const toText = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/**
 * "25/12/2026" -> "2026-12-25", or null when it isn't a real date yet. A short year
 * counts too, as printed on many papers: 25/12/26 is 2026 and 25/12/98 is 1998.
 * (19 and 20 may be the start of 1998 or 2026, so they wait for the rest.)
 */
const toIso = (text: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}|\d{2})$/.exec(text);
  if (!m) return null;
  const [, d, mo, year] = m;
  if (year === "19" || year === "20") return null;
  const y = year!.length === 4 ? year! : `${Number(year) > (new Date().getFullYear() % 100) + 20 ? "19" : "20"}${year}`;
  const date = new Date(Number(y), Number(mo) - 1, Number(d));
  if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return null;
  return `${y}-${mo}-${d}`;
};

const two = (n: string) => n.padStart(2, "0");

/** Adds the slashes while typing: 2512 -> 25/12, and the zeros for 5/8/2026 -> 05/08/2026 */
const shape = (raw: string, before = "") => {
  // Pasted or filled in as one piece.
  const whole = /^\s*(\d{1,2})\D(\d{1,2})\D(\d{4}|\d{2})\s*$/.exec(raw);
  if (whole && raw.length > before.length + 1) return `${two(whole[1]!)}/${two(whole[2]!)}/${whole[3]}`;
  // A slash, dot, dash or space typed after a single digit.
  const day = /^(\d)\D$/.exec(raw);
  if (day) return `0${day[1]}`;
  const month = /^(\d{2})\D?(\d)\D$/.exec(raw);
  if (month) return `${month[1]}/0${month[2]}`;
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
};

/**
 * A date you can type (DD/MM/YYYY) or pick from the calendar button.
 * Works like <input type="date">: value and onChange use "YYYY-MM-DD".
 */
export function DateInput({
  value,
  onChange,
  className,
  id,
  min,
  max,
  iconClassName,
}: {
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  className?: string;
  id?: string;
  min?: string;
  max?: string;
  iconClassName?: string;
}) {
  const [text, setText] = useState(toText(value));
  const [left, setLeft] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // A date chosen from the calendar (or set by the page) shows in the box.
  useEffect(() => {
    if ((toIso(text) ?? "") !== (value ?? "")) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function type(raw: string) {
    const next = shape(raw, text);
    setText(next);
    // Not a full date (yet): empty, so an older date is never kept by mistake.
    const iso = toIso(next) ?? "";
    if (iso !== (value ?? "")) onChange({ target: { value: iso } });
  }

  /** Leaving the box: show the full year, and turn red when the date isn't complete. */
  function leave() {
    setLeft(true);
    const iso = toIso(text);
    if (iso) setText(toText(iso));
  }

  function openCalendar() {
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  }

  const bad = text !== "" && !toIso(text) && (left || text.length === 10);
  return (
    <span className="relative flex w-full min-w-0 items-center">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        value={text}
        onChange={(e) => type(e.target.value)}
        onFocus={() => setLeft(false)}
        onBlur={leave}
        aria-invalid={bad || undefined}
        className={cn(className, "pr-11", bad && "text-rose-600")}
      />
      <button
        type="button"
        onClick={openCalendar}
        aria-label="Pick from calendar"
        className={cn("absolute right-1.5 flex size-8 items-center justify-center rounded-lg opacity-60 hover:opacity-100", iconClassName)}
      >
        <CalendarDays className="size-[18px]" />
      </button>
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        min={min}
        max={max}
        value={value ?? ""}
        onChange={(e) => {
          setText(toText(e.target.value));
          onChange({ target: { value: e.target.value } });
        }}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
    </span>
  );
}
