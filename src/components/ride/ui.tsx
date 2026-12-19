"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronDown, Search, X } from "lucide-react";
import { DateInput } from "@/components/ui/DateInput";
import { cn } from "@/lib/utils";

/**
 * Building blocks for the rider app. Riders use it outdoors on cheap phones,
 * often one-handed: big type, high contrast, and the main action at the
 * bottom where the thumb is.
 */

/** A screen: optional top bar, a scrolling body, and actions pinned to the bottom. */
export function Screen({
  title,
  onBack,
  right,
  children,
  footer,
  tone = "light",
  className,
}: {
  title?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tone?: "light" | "dark";
  className?: string;
}) {
  const dark = tone === "dark";
  return (
    <div className={cn("flex h-full min-h-0 flex-col", dark ? "bg-r-card2 text-white" : "bg-r-app text-r-fg")}>
      {(title || onBack || right) && (
        <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className={cn(
                "flex size-11 items-center justify-center rounded-full",
                dark ? "text-white hover:bg-white/10" : "text-r-fg hover:bg-white/5",
              )}
            >
              <ArrowLeft className="size-6" />
            </button>
          ) : (
            <span className="w-2" />
          )}
          <h1 className="font-display min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
          {right}
        </header>
      )}
      <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6", className)}>{children}</div>
      {footer && (
        <div
          className={cn(
            "shrink-0 space-y-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3",
            dark ? "bg-r-card2" : "border-t border-white/[0.07] bg-r-card",
          )}
        >
          {footer}
        </div>
      )}
    </div>
  );
}

type ButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "dark" | "light" | "ghost" | "ghost-dark" | "quiet-dark" | "danger" | "danger-ghost";
  disabled?: boolean;
  className?: string;
  icon?: ReactNode;
};

/** A full-width button, at least 56px tall so it is easy to hit on the move. */
export function BigButton({ children, onClick, variant = "primary", disabled, className, icon }: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "font-display flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-bold transition-[transform,background-color] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100",
        variant === "primary" && "bg-leaf text-r-onleaf hover:bg-[#9be88f]",
        variant === "dark" && "bg-r-card2 text-white hover:bg-[#2c312f]",
        variant === "light" && "bg-r-card text-r-fg ring-1 ring-white/10 hover:bg-r-card2",
        variant === "ghost" && "text-r-fg/70 hover:bg-white/5",
        variant === "ghost-dark" && "text-white/80 hover:bg-white/10",
        variant === "quiet-dark" && "bg-white/10 text-white",
        variant === "danger-ghost" && "text-rose-300 hover:bg-rose-500/10",
        variant === "danger" && "bg-rose-500/10 text-rose-300 ring-1 ring-rose-400/25",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function Card({ children, className, tone = "white" }: { children: ReactNode; className?: string; tone?: "white" | "ink" | "mint" }) {
  return (
    <div
      className={cn(
        "rounded-3xl p-4",
        tone === "white" && "bg-r-card shadow-[0_1px_2px_rgb(19_63_62/0.06)] ring-1 ring-white/[0.07]",
        tone === "ink" && "bg-r-card2 text-white",
        tone === "mint" && "bg-leaf/15",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Chip({
  children,
  tone = "mint",
  size = "md",
  className,
}: {
  children: ReactNode;
  tone?: "mint" | "amber" | "rose" | "stone" | "ink" | "sky" | "glass" | "white";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-semibold",
        size === "sm" && "px-2 py-0.5 text-xs",
        size === "md" && "px-2.5 py-1 text-xs",
        size === "lg" && "px-3 py-1.5 text-sm",
        tone === "mint" && "bg-leaf/15 text-leaf",
        tone === "amber" && "bg-amber-400/15 text-amber-100",
        tone === "rose" && "bg-rose-500/15 text-rose-300",
        tone === "stone" && "bg-white/10 text-white/70",
        tone === "ink" && "bg-r-card2 text-white",
        tone === "sky" && "bg-sky-400/15 text-sky-300",
        tone === "glass" && "bg-white/10 text-white/80",
        tone === "white" && "bg-r-card text-r-fg shadow",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A small caption above a group. */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-xs font-semibold uppercase tracking-[0.12em] text-r-fg/50", className)}>{children}</p>;
}

/** A sheet that slides up over the screen. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose?: () => void; title?: string; children: ReactNode }) {
  return (
    <div className={cn("absolute inset-0 z-30 flex flex-col justify-end", !open && "pointer-events-none")} aria-hidden={!open}>
      <div
        className={cn("absolute inset-0 bg-black/60 transition-opacity duration-300", open ? "opacity-100" : "opacity-0")}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={title}
        className={cn(
          "relative max-h-[92%] overflow-y-auto rounded-t-[28px] bg-r-card px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 text-r-fg transition-transform duration-300 ease-out",
          open ? "translate-y-0" : "translate-y-full",
        )}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-white/15" />
        {(title || onClose) && (
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">{title}</h2>
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full hover:bg-white/5">
                <X className="size-5" />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

const FIELD_BOX =
  "flex h-[52px] items-center gap-2 rounded-xl border border-white/15 bg-r-card px-4 transition-[border-color,box-shadow] focus-within:border-leaf focus-within:ring-4 focus-within:ring-leaf/10";

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[14px] font-medium text-r-fg/80">{children}</span>;
}

/** A plain text field: label above, white box, thin border. */
export function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  inputMode,
  hint,
  prefix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  inputMode?: "numeric" | "tel" | "text" | "decimal";
  hint?: string;
  prefix?: string;
}) {
  return (
    <label className="block">
      <FieldLabel>{label}</FieldLabel>
      <span className={FIELD_BOX}>
        {prefix && <span className="text-[16px] text-r-fg/45">{prefix}</span>}
        {type === "date" ? (
          <DateInput
            value={value}
            onChange={(e) => onChange(e.target.value)}
            iconClassName="-right-1 text-r-fg"
            className="ride-input h-full w-full min-w-0 bg-transparent text-[16px] text-r-fg outline-none placeholder:text-r-fg/35"
          />
        ) : (
          <input
            type={type}
            value={value}
            inputMode={inputMode}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            className="ride-input h-full w-full min-w-0 bg-transparent text-[16px] text-r-fg outline-none placeholder:text-r-fg/35"
          />
        )}
      </span>
      {hint && <span className="mt-1.5 block text-[13px] text-r-fg/50">{hint}</span>}
    </label>
  );
}

/** The closed state shared by SelectField and ChoiceField: looks like a field. */
function PickerButton({ open, onClick, text, empty }: { open: boolean; onClick: () => void; text: string; empty: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={cn(FIELD_BOX, "w-full text-left", open && "border-leaf ring-4 ring-leaf/10")}
    >
      <span className={cn("min-w-0 flex-1 truncate text-[16px]", empty ? "text-r-fg/35" : "text-r-fg")}>{text}</span>
      <ChevronDown className={cn("size-5 shrink-0 text-r-fg/50 transition-transform", open && "rotate-180")} />
    </button>
  );
}

function OptionRow({ on, label, note, onClick, role }: { on: boolean; label: string; note?: string; onClick: () => void; role: "radio" | "option" }) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === "radio" ? on : undefined}
      aria-selected={role === "option" ? on : undefined}
      onClick={onClick}
      className={cn("flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left", on ? "bg-leaf/15" : "hover:bg-white/[0.03]")}
    >
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px]", on ? "font-medium text-leaf" : "text-r-fg")}>{label}</span>
        {note && <span className="mt-0.5 block text-[13px] text-r-fg/50">{note}</span>}
      </span>
      {on && <Check className="mt-0.5 size-4 shrink-0 text-leaf" strokeWidth={2.5} />}
    </button>
  );
}

const PANEL = "mt-2 rounded-xl border border-white/10 bg-r-card p-1.5 shadow-[0_8px_24px_rgb(19_63_62/0.08)]";

/** Pick one from a longer list (areas, towns), with a search box when it is long. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = "Choose one",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const shown = options.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <PickerButton open={open} onClick={() => setOpen((o) => !o)} text={value || placeholder} empty={!value} />
      {open && (
        <div className={PANEL}>
          {options.length > 8 && (
            <label className="mb-1 flex h-10 items-center gap-2 rounded-lg bg-r-card2 px-3">
              <Search className="size-4 shrink-0 text-r-fg/40" />
              <span className="sr-only">Search</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-r-fg/35"
              />
            </label>
          )}
          <div role="listbox" aria-label={label} className="max-h-60 overflow-y-auto">
            {shown.map((o) => (
              <OptionRow
                key={o}
                role="option"
                on={o === value}
                label={o}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                  setQuery("");
                }}
              />
            ))}
            {shown.length === 0 && <p className="px-3 py-3 text-[14px] text-r-fg/50">No match. Try another spelling.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Pick one answer from a short list. */
export function ChoiceField({
  label,
  value,
  onChange,
  options,
  placeholder = "Choose one",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string; note?: string }[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <PickerButton open={open} onClick={() => setOpen((o) => !o)} text={chosen?.label ?? placeholder} empty={!chosen} />
      {open && (
        <div role="radiogroup" aria-label={label} className={PANEL}>
          {options.map((o) => (
            <OptionRow
              key={o.value}
              role="radio"
              on={o.value === value}
              label={o.label}
              note={o.note}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Separate boxes for a short code (SMS code, delivery code). */
export function CodeBoxes({ length, value, onChange, dark }: { length: number; value: string; onChange: (v: string) => void; dark?: boolean }) {
  return (
    <label className="relative block">
      <span className="sr-only">Code</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
        inputMode="numeric"
        autoComplete="one-time-code"
        className="absolute inset-0 z-10 w-full opacity-0"
      />
      <span className="flex justify-center gap-2.5">
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={cn(
              "font-display flex h-16 w-14 items-center justify-center rounded-2xl text-3xl font-bold",
              dark ? "bg-white/10 text-white" : "bg-r-card",
              i === value.length ? (dark ? "ring-2 ring-leaf" : "ring-2 ring-leaf") : dark ? "ring-1 ring-white/20" : "ring-1 ring-white/15",
            )}
          >
            {value[i] ?? ""}
          </span>
        ))}
      </span>
    </label>
  );
}

/** Parcela's mark. */
export function Mark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icons/icon-192.png" alt="" className={cn("rounded-xl", className)} />
  );
}
