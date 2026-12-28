import type { Metadata } from "next";
import { PrintTermsButton } from "@/components/ride/PrintTermsButton";
import { TermsBody } from "@/components/ride/TermsBody";

export const metadata: Metadata = {
  title: "Parcela rider terms",
  robots: { index: false, follow: false },
};

/** The rider terms on their own page, linked from sign-up. */
export default function RiderTermsPage() {
  return (
    <div className="flex min-h-dvh justify-center bg-r-app text-r-fg">
      <main className="w-full max-w-[460px] px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <p className="text-[13px] font-medium uppercase tracking-wide text-leaf">Parcela</p>
        <h1 className="font-display mt-1 text-[1.6rem] font-semibold leading-tight">Rider terms</h1>
        <div className="mt-5">
          <TermsBody />
        </div>
        <div className="mt-8">
          <PrintTermsButton />
        </div>
      </main>
    </div>
  );
}
