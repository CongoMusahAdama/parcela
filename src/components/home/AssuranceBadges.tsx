import type React from "react";
import { Clock3, Navigation, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const BADGES = [
  { icon: Clock3, label: "Bookings open 24/7" },
  { icon: ShieldCheck, label: "Price confirmed before pickup" },
  { icon: Navigation, label: "Tracking on every delivery" },
] as const;

/** Short reassurance line used on dark backgrounds (hero, booking header). */
export function AssuranceBadges({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-x-5 gap-y-2", className)} style={style}>
      {BADGES.map(({ icon: Icon, label }) => (
        <li key={label} className="font-body flex items-center gap-1.5 text-[13px] text-white/85">
          <Icon className="size-4 shrink-0 text-leaf" strokeWidth={2.25} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
