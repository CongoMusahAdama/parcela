import Link from "next/link";
import { ArrowRight, Bike, ClipboardCheck, Navigation, PackageCheck } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { SectionHeading } from "@/components/home/SectionHeading";
import { cn } from "@/lib/utils";

/** One row per tracking stage, stepping from light to deep green (like the steps a parcel takes). */
const STAGES = [
  {
    label: "Booked.",
    text: "Your customer gets a tracking code straight away.",
    icon: ClipboardCheck,
    circle: "bg-mint text-forest",
    pill: "bg-mint text-ink",
  },
  {
    label: "Picked up.",
    text: "A Parcela rider collects it from your shop.",
    icon: Bike,
    circle: "bg-leaf text-ink",
    pill: "bg-leaf text-ink",
  },
  {
    label: "On the way.",
    text: "Live status from pickup to the door.",
    icon: Navigation,
    circle: "bg-forest text-leaf",
    pill: "bg-forest text-white",
  },
  {
    label: "Delivered.",
    text: "Marked done the moment it reaches the door.",
    icon: PackageCheck,
    circle: "bg-ink text-leaf",
    pill: "bg-ink text-white",
  },
] as const;

export function TrackingSection() {
  return (
    <section id="tracking" className="scroll-mt-24 border-t border-slate-900/[0.06] bg-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div>
          <Reveal>
            <p className="font-display text-xs font-medium uppercase tracking-[0.14em] text-forest/70">
              Tracking on every delivery
            </p>
          </Reveal>
          <SectionHeading className="mt-4 text-[clamp(2rem,4.4vw,3.1rem)] text-ink">
            Your customers always know where their order is
          </SectionHeading>
          <Reveal delay={1}>
            <p className="font-body mt-5 max-w-md text-sm leading-relaxed text-ink/70 sm:text-base">
              Every delivery gets a tracking link, so your customers stop calling to ask where
              their order is.
            </p>
          </Reveal>
          <Reveal delay={2}>
            <Link
              href="/d"
              className="font-display mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(19_63_62/0.18)] transition-colors hover:bg-forest"
            >
              Track a delivery
              <ArrowRight className="size-4" />
            </Link>
          </Reveal>
        </div>

        <div className="space-y-3 sm:space-y-4">
          {STAGES.map((stage, index) => {
            const Icon = stage.icon;
            return (
              <Reveal key={stage.label} delay={Math.min(index, 3) as 0 | 1 | 2 | 3}>
                <div className="flex items-center gap-3 sm:gap-4">
                  <span
                    className={cn(
                      "flex size-16 shrink-0 items-center justify-center rounded-full sm:size-[88px]",
                      stage.circle,
                    )}
                  >
                    <Icon className="size-6 sm:size-7" strokeWidth={2} />
                  </span>
                  <p
                    className={cn(
                      "font-display flex min-h-16 flex-1 items-center rounded-full px-6 py-3 text-[15px] leading-snug sm:min-h-[88px] sm:px-10 sm:text-lg",
                      stage.pill,
                    )}
                  >
                    <span>
                      <span className="font-semibold">{stage.label}</span> {stage.text}
                    </span>
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
