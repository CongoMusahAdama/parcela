"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";

/** Saves the rider terms as a PDF to print and sign. */
export function PrintTermsButton() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setProblem("");
          try {
            const [{ buildRiderAgreement }, { downloadFile }] = await Promise.all([
              import("@/lib/rider-agreement"),
              import("@/lib/business-contract"),
            ]);
            downloadFile(await buildRiderAgreement());
          } catch {
            setProblem("Could not make the PDF. Check your internet and try again.");
          } finally {
            setBusy(false);
          }
        }}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <Download className="size-5" />} Download to print and sign
      </button>
      {problem && (
        <p role="alert" className="mt-2 text-center text-[14px] text-rose-300">
          {problem}
        </p>
      )}
    </div>
  );
}
