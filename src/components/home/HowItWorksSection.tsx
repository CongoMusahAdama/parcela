import { Bike, ChevronDown, Navigation, PackageCheck, ShoppingBag } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { cn } from "@/lib/utils";

type Tone = "teal" | "navy";

const STEPS: Array<{
  title: string;
  tag: string;
  description: string;
  icon: typeof ShoppingBag;
  tone: Tone;
}> = [
  {
    title: "Order",
    tag: "Your shop",
    description:
      "Your customer picks Parcela at checkout, or you send us the order on WhatsApp.",
    icon: ShoppingBag,
    tone: "teal",
  },
  {
    title: "Pick up",
    tag: "Rider",
    description:
      "A Parcela rider collects it from your shop. Between cities, it rides the bus with a rider at each end.",
    icon: Bike,
    tone: "navy",
  },
  {
    title: "On the way",
    tag: "Live tracking",
    description:
      "Your customer follows every step with one tracking code, so nobody calls to ask where it is.",
    icon: Navigation,
    tone: "navy",
  },
  {
    title: "Delivered",
    tag: "Your customer",
    description: "The order reaches your customer's door, and the tracking page marks it delivered.",
    icon: PackageCheck,
    tone: "teal",
  },
];

/**
 * Desktop: staggered zig-zag cards joined by dashed elbow arrows.
 * Positions are % of the row so the arrows always land on the next card:
 *   cards are 200px tall, 40% wide, left offsets 0 / 50% / 8% / 60%.
 *   Like the reference: 1→2 and 3→4 overlap (next card starts 130px down, elbow
 *   48px → 130px); 2→3 has a 40px gap so its elbow leaves card 2 below card 1
 *   (110px → 240px) and never crosses it. Arrows land at 68% / 20% / 78% of the row.
 */
const DESKTOP_LAYOUT = [
  { offset: "lg:ml-0", gap: "", elbow: { side: "right", span: "70%", top: 48, height: 82 } },
  { offset: "lg:ml-[50%]", gap: "lg:-mt-[70px]", elbow: { side: "left", span: "75%", top: 110, height: 130 } },
  { offset: "lg:ml-[8%]", gap: "lg:mt-10", elbow: { side: "right", span: "75%", top: 48, height: 82 } },
  { offset: "lg:ml-[60%]", gap: "lg:-mt-[70px]", elbow: null },
] as const;

function Elbow({
  side,
  span,
  top,
  height,
}: {
  side: "left" | "right";
  span: string;
  top: number;
  height: number;
}) {
  const isRight = side === "right";
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute hidden border-dashed border-primary/45 lg:block",
        isRight
          ? "rounded-tr-2xl border-r-[1.5px] border-t-[1.5px]"
          : "rounded-tl-2xl border-l-[1.5px] border-t-[1.5px]",
      )}
      style={{
        top,
        height,
        width: `calc(${span} - 12px)`,
        ...(isRight ? { left: "calc(100% + 12px)" } : { right: "calc(100% + 12px)" }),
      }}
    >
      <ChevronDown
        className={cn(
          "absolute -bottom-2 size-4 text-primary",
          isRight ? "-right-[8.5px]" : "-left-[8.5px]",
        )}
        strokeWidth={2.5}
      />
    </div>
  );
}

function StepCard({ index }: { index: number }) {
  const step = STEPS[index];
  const layout = DESKTOP_LAYOUT[index];
  const Icon = step.icon;
  const teal = step.tone === "teal";

  return (
    <div className={cn("relative lg:w-[40%]", layout.offset, layout.gap)}>
      <Reveal delay={Math.min(index, 3) as 0 | 1 | 2 | 3}>
        <article
          className={cn(
            "flex gap-4 rounded-[1.75rem] p-4 sm:gap-5 sm:p-5 lg:h-[200px]",
            teal ? "bg-mint" : "bg-[#eef3ee]",
          )}
        >
          <div
            className={cn(
              "flex w-11 shrink-0 items-center justify-center rounded-full py-5",
              teal ? "bg-forest text-white" : "bg-ink text-leaf",
            )}
          >
            <span className="font-display rotate-180 whitespace-nowrap text-xs font-semibold tracking-wide [writing-mode:vertical-rl]">
              {step.tag}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col py-1">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full",
                  teal ? "bg-white text-forest" : "bg-white text-ink",
                )}
              >
                <Icon className="size-[18px]" strokeWidth={2} />
              </span>
              <h3 className="font-display text-xl font-semibold tracking-tight text-foreground">
                <span className="text-primary">{index + 1}</span> {step.title}
              </h3>
            </div>
            <p className="font-body mt-4 text-sm leading-relaxed text-slate-600 lg:mt-auto">
              {step.description}
            </p>
          </div>
        </article>
      </Reveal>
      {layout.elbow && <Elbow {...layout.elbow} />}
      {/* Mobile / tablet: short dashed link to the next card */}
      {index < STEPS.length - 1 && (
        <div aria-hidden className="ml-[37px] h-6 border-l-[1.5px] border-dashed border-primary/45 sm:ml-[42px] lg:hidden" />
      )}
    </div>
  );
}

export function HowItWorksSection() {
  return (
    <section id="how" className="scroll-mt-24 bg-white">
      <div className="mx-auto max-w-6xl px-4 pb-10 pt-14 sm:px-8 sm:py-24">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <Reveal>
              <span className="font-display inline-flex rounded-full bg-mint px-4 py-2 text-xs font-semibold text-forest">
                How it works
              </span>
            </Reveal>
            <Reveal delay={1}>
              <h2 className="font-display mt-5 text-[clamp(1.9rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-tight text-foreground">
                From your shop to your customer&apos;s door
              </h2>
            </Reveal>
            <Reveal delay={2}>
              <p className="font-body mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
                Every order gets a rider, a tracking code and a clear path, whether it stays in
                town or crosses the country.
              </p>
            </Reveal>
          </div>

          <Reveal delay={2}>
            <div className="flex items-end">
              <div className="flex h-14 flex-col justify-center bg-[#eef3ee] px-5">
                <span className="font-display text-sm font-semibold text-foreground">Same city</span>
                <span className="font-body text-xs text-muted">4 steps</span>
              </div>
              <div className="flex h-[88px] flex-col justify-end bg-leaf px-5 pb-3.5 text-ink">
                <span className="font-display text-sm font-semibold">Between cities</span>
                <span className="font-body text-xs text-ink/70">6 steps, by bus</span>
              </div>
            </div>
          </Reveal>
        </div>

        <div className="relative mt-12 lg:mt-16">
          {STEPS.map((_, index) => (
            <StepCard key={STEPS[index].title} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
