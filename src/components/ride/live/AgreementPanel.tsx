"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { downloadFile } from "@/lib/business-contract";
import { renderPdfPages } from "@/lib/pdf-pages";
import { buildRiderAgreement } from "@/lib/rider-agreement";
import type { RiderMe } from "@/lib/rider-api";

const seenKey = (me: RiderMe) => `parcela-agreement-seen:${me.id}:${me.termsVersion}`;

/** Has this rider opened the current version of their agreement on this phone? */
export function agreementSeen(me: RiderMe) {
  try {
    return window.localStorage.getItem(seenKey(me)) === "1";
  } catch {
    return true;
  }
}

/** The approved rider's own agreement: to read here and download. */
export function AgreementPanel({ me }: { me: RiderMe }) {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [problem, setProblem] = useState("");
  const [canShare, setCanShare] = useState(false);
  // The letter as it was when opened: what they read is what they download.
  const rider = useRef(me);

  useEffect(() => {
    let open = true;
    void (async () => {
      try {
        const accepted = rider.current.termsAcceptedAt;
        const made = await buildRiderAgreement(rider.current, accepted ? new Date(accepted) : new Date());
        if (!open) return;
        setFile(made);
        setCanShare(Boolean(navigator.canShare?.({ files: [made] })));
        try {
          window.localStorage.setItem(seenKey(rider.current), "1");
        } catch {
          // Private mode: the reminder stays, nothing else changes.
        }
        const drawn = await renderPdfPages(made, 1.6).catch(() => null);
        if (!open) return;
        if (drawn) setPages(drawn);
        else setProblem("The letter can't be shown here, but you can still download it.");
      } catch {
        if (open) setProblem("Couldn't make your agreement. Check your internet and open this page again.");
      }
    })();
    return () => {
      open = false;
    };
  }, []);

  return (
    <>
      <p className="mt-4 text-[14px] leading-relaxed text-r-fg/65">
        This is your agreement with Parcela. There is nothing to sign: you accepted it in this app. Your guarantor sends us the I AGREE message on the last page. Keep a copy.
      </p>
      <button
        type="button"
        disabled={!file}
        onClick={() => file && downloadFile(file)}
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf text-[15px] font-semibold text-r-onleaf disabled:opacity-60"
      >
        {file ? <Download className="size-4" /> : <Loader2 className="size-4 animate-spin" />} Download my agreement
      </button>
      {canShare && file && (
        <button
          type="button"
          onClick={() => void navigator.share({ files: [file] }).catch(() => undefined)}
          className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-r-card text-[15px] font-semibold ring-1 ring-white/[0.07]"
        >
          <Share2 className="size-4" /> Send or save another way
        </button>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-center text-[14px] text-rose-300">
          {problem}
        </p>
      )}
      <div className="mt-4 space-y-3">
        {pages
          ? pages.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt={`Agreement page ${i + 1} of ${pages.length}`} className="w-full rounded-xl bg-white" />
            ))
          : !problem && <div className="aspect-[210/297] w-full animate-pulse rounded-xl bg-r-card2" />}
      </div>
    </>
  );
}
