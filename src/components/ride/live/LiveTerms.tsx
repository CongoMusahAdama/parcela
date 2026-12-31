"use client";

import { useState } from "react";
import { ArrowLeft, Check, FileText, Loader2 } from "lucide-react";
import { TermsBody } from "@/components/ride/TermsBody";
import { cn } from "@/lib/utils";

/**
 * The rider reads the terms and ticks "I accept". Used before sending an
 * application, and when the terms change for riders already working.
 */
export function LiveTerms({
  title,
  intro,
  action,
  onAccept,
  onBack,
}: {
  title: string;
  intro: string;
  action: string;
  onAccept: () => Promise<void>;
  onBack?: () => void;
}) {
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  return (
    <div className="flex h-full min-h-0 flex-col bg-r-app text-r-fg">
      <header className="flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
            <ArrowLeft className="size-6" />
          </button>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-leaf/15 text-leaf">
          <FileText className="size-6" />
        </span>
        <h1 className="font-display mt-4 text-[1.55rem] font-semibold leading-tight">{title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-r-fg/60">{intro}</p>
        <div className="mt-6 rounded-[24px] bg-r-card p-5 ring-1 ring-white/[0.06]">
          <TermsBody />
        </div>
      </div>
      <div className="shrink-0 space-y-3 border-t border-white/[0.06] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={ticked}
          onClick={() => setTicked((t) => !t)}
          className="flex w-full items-start gap-3 text-left"
        >
          <span
            className={cn(
              "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md ring-2",
              ticked ? "bg-leaf text-r-onleaf ring-leaf" : "ring-white/25",
            )}
          >
            {ticked && <Check className="size-4" strokeWidth={3} />}
          </span>
          <span className="text-[14px] leading-snug text-r-fg/80">
            I have read the Parcela rider terms and I accept them. I will wear my helmet and vest, ride safely, keep my insurance valid and report any accident. My guarantor agrees to cover any Parcela money I don&apos;t hand in.
          </span>
        </button>
        {problem && <p className="text-[14px] text-rose-300">{problem}</p>}
        <button
          type="button"
          disabled={!ticked || busy}
          onClick={async () => {
            setBusy(true);
            setProblem("");
            try {
              await onAccept();
            } catch (e) {
              setProblem(e instanceof Error ? e.message : "Something went wrong. Try again.");
            } finally {
              setBusy(false);
            }
          }}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[16px] font-semibold text-r-onleaf disabled:opacity-40"
        >
          {busy && <Loader2 className="size-5 animate-spin" />} {action}
        </button>
      </div>
    </div>
  );
}
