import { MessageCircle, ShoppingBag, Smartphone, Store, UtensilsCrossed } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { SectionHeading } from "@/components/home/SectionHeading";
import { linkTargetProps } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

/** Deep teal used for the highlighted card and the buttons in this section. */
const DEEP = "bg-ink";

type Audience = {
  title: string;
  description: string;
  icon: typeof ShoppingBag;
  cta: "talk" | "book";
  ctaLabel: string;
};

const AUDIENCES: Audience[] = [
  {
    title: "Online stores",
    description:
      "Add Parcela to your checkout, and every order goes out with a rider and a tracking link.",
    icon: ShoppingBag,
    cta: "talk",
    ctaLabel: "Talk to us",
  },
  {
    title: "Shops without a website",
    description: "Book a delivery in a minute. Send us the order and we handle the rest.",
    icon: Store,
    cta: "book",
    ctaLabel: "Book a delivery",
  },
  {
    title: "Restaurants",
    description: "Get food to your customers on time, with a rider who knows the way.",
    icon: UtensilsCrossed,
    cta: "book",
    ctaLabel: "Book a delivery",
  },
  {
    title: "Instagram & WhatsApp sellers",
    description: "Sell in your DMs, and we deliver it. Your customer gets a tracking code.",
    icon: Smartphone,
    cta: "book",
    ctaLabel: "Book a delivery",
  },
];

export function WhoItsForSection({
  bookingHref,
  talkHref,
}: {
  bookingHref: string;
  talkHref: string;
}) {
  return (
    <section id="businesses" className="scroll-mt-24 bg-white">
      <div className="mx-auto max-w-6xl px-3 pb-14 pt-4 sm:px-8 sm:py-20">
        <div className="rounded-[2rem] bg-mint px-5 py-10 sm:px-10 sm:py-14 lg:px-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <SectionHeading className="text-[clamp(1.9rem,4vw,2.75rem)] text-ink">
                Who it&apos;s for
              </SectionHeading>
              <Reveal delay={1}>
                <p className="font-body mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Any business that needs orders delivered, with or without a website. You
                  sell, we pick up and deliver, and your customer tracks it to the door.
                </p>
              </Reveal>
            </div>
            <Reveal delay={1}>
              <a
                href={bookingHref}
                {...linkTargetProps(bookingHref)}
                className={cn(
                  "font-display inline-flex h-11 shrink-0 items-center justify-center rounded-full px-6 text-sm font-semibold text-white transition-opacity hover:opacity-90",
                  DEEP,
                )}
              >
                Book a delivery
              </a>
            </Reveal>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {AUDIENCES.map((item, index) => {
              const highlighted = index === 0;
              const Icon = item.icon;
              const href = item.cta === "talk" ? talkHref : bookingHref;
              return (
                <Reveal key={item.title} delay={Math.min(index, 3) as 0 | 1 | 2 | 3} className="h-full">
                  <article
                    className={cn(
                      "flex h-full flex-col rounded-[1.5rem] p-6 sm:min-h-[300px] transition-transform duration-300 hover:-translate-y-1",
                      highlighted ? `${DEEP} text-white` : "bg-[#c4ecbd] text-ink",
                    )}
                  >
                    <Icon
                      className={cn("size-8", highlighted ? "text-leaf" : "text-ink")}
                      strokeWidth={1.5}
                    />
                    <h3 className="font-display mt-8 text-[1.6rem] font-normal leading-[1.15] tracking-tight">
                      {item.title}
                    </h3>
                    <p
                      className={cn(
                        "font-body mt-4 text-sm leading-relaxed",
                        highlighted ? "text-white/75" : "text-ink/75",
                      )}
                    >
                      {item.description}
                    </p>
                    <div className="mt-auto pt-6">
                      <a
                        href={href}
                        {...linkTargetProps(href)}
                        className={cn(
                          "font-display inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold transition-opacity hover:opacity-90",
                          highlighted ? "bg-leaf text-ink" : `${DEEP} text-white`,
                        )}
                      >
                        {item.cta === "talk" && <MessageCircle className="size-4" />}
                        {item.ctaLabel}
                      </a>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
