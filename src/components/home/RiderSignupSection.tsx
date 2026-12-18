import Link from "next/link";
import { ArrowRight, Banknote, Clock3, Smartphone, Check } from "lucide-react";
import { Reveal } from "@/components/home/Reveal";
import { SectionHeading } from "@/components/home/SectionHeading";
import { RIDER_SIGNUP_PATH } from "@/lib/landing-contact";

const PERKS = [
  { icon: Banknote, title: "Keep 90% of every fee", text: "Paid into your Parcela wallet as soon as you deliver." },
  { icon: Smartphone, title: "Withdraw to MoMo any time", text: "Your money, when you want it." },
  { icon: Clock3, title: "Ride when you're free", text: "Go online and offline in the app." },
] as const;

const NEEDS = [
  "Ghana Card",
  "Class A riding licence",
  "Motorbike with its papers",
  "Helmet and reflective vest",
  "At least 1 year of riding",
  "MoMo number in your name",
  "A guarantor",
];

/** "Become a rider": the way into the rider app from the main website. */
export function RiderSignupSection() {
  return (
    <section id="riders" className="scroll-mt-24 border-t border-slate-900/5 bg-mint/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Reveal>
          <p className="font-body text-xs font-semibold uppercase tracking-[0.14em] text-forest">Ride with Parcela</p>
          <SectionHeading className="mt-3 text-[clamp(1.9rem,3.6vw,2.6rem)]">
            Have a motorbike? Earn delivering with us.
          </SectionHeading>
          <p className="font-body mt-3 max-w-xl text-sm leading-relaxed text-ink/70 sm:text-base">
            Deliver parcels for shops and online sellers in Sekondi-Takoradi. Sign up on your phone in a few
            minutes, and we&apos;ll call you once your documents are checked.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgb(19_63_62/0.06)] sm:block">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf text-ink">
                  <Icon className="size-4" strokeWidth={2.25} />
                </span>
                <span className="block">
                  <span className="font-display block text-[15px] font-semibold text-ink sm:mt-3">{title}</span>
                  <span className="font-body mt-1 block text-sm text-ink/60">{text}</span>
                </span>
              </li>
            ))}
          </ul>
          <Link
            href={RIDER_SIGNUP_PATH}
            className="font-display mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-forest"
          >
            Become a rider
            <ArrowRight className="size-4" />
          </Link>
        </Reveal>
        <Reveal>
          <div className="rounded-[1.75rem] bg-ink p-6 text-white sm:p-8">
            <p className="font-display text-lg font-semibold">What you need</p>
            <ul className="mt-4 space-y-3">
              {NEEDS.map((n) => (
                <li key={n} className="font-body flex items-center gap-3 text-[15px] text-white/85">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-leaf/20 text-leaf">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  {n}
                </li>
              ))}
            </ul>
            <p className="font-body mt-5 border-t border-white/10 pt-4 text-sm text-white/55">
              Police clearance can follow within 30 days. Parcela gives you the delivery bag.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
