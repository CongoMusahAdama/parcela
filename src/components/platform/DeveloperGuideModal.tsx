"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenText, Check, Copy, FileCode2, FileDown, Loader2 } from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { buildDeveloperGuide, buildGeneralGuide, guideToHtmlBody, GUIDE_CSS } from "@/lib/developer-guide";
import { buildGuidePdf } from "@/lib/developer-guide-pdf";
import { DEFAULT_LOCATIONS, fetchLocations } from "@/lib/locations";
import { showValidationAlert } from "@/lib/sweetalert";
import type { DeliveryBusinessRow } from "@/lib/platform-api";
import { cn } from "@/lib/utils";

const btn =
  "font-display inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300";

const origin = () => (typeof window === "undefined" ? "https://www.useparcela.com" : window.location.origin);

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The guide for whoever connects this business: its developer, or the owner when no
 * developer is needed. Without a business, the general guide for any developer.
 */
export function DeveloperGuideModal({ business, onClose }: { business?: DeliveryBusinessRow; onClose: () => void }) {
  const [locations, setLocations] = useState(DEFAULT_LOCATIONS);
  useEffect(() => {
    if (business) return;
    let open = true;
    void fetchLocations().then((l) => open && setLocations(l));
    return () => {
      open = false;
    };
  }, [business]);
  const guide = useMemo(
    () => (business ? buildDeveloperGuide(business, origin()) : buildGeneralGuide(origin(), locations)),
    [business, locations],
  );
  const body = useMemo(() => guideToHtmlBody(guide.markdown), [guide]);
  const [copied, setCopied] = useState(false);
  const [making, setMaking] = useState(false);

  async function downloadPdf() {
    setMaking(true);
    try {
      const pdf = await buildGuidePdf(guide, business);
      pdf.save(`${guide.fileName}.pdf`);
    } catch (err) {
      await showValidationAlert({ title: "Couldn't make the PDF", text: err instanceof Error ? err.message : "Try again." });
    } finally {
      setMaking(false);
    }
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={guide.forDeveloper ? "Developer guide" : "Setup guide"}
      title={business?.name ?? "For any developer"}
      subtitle={
        !business
          ? "Download the PDF and send it to BigM Technologies or any developer. It has no order key: send each business's key separately."
          : guide.forDeveloper
          ? "Download the PDF and send it to their developer. It has no order key: send the key separately."
          : "No developer needed for this setup type. Send this to the business."
      }
      leading={<BookOpenText className="size-5 text-forest" />}
      maxWidthClass="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            className={btn}
            onClick={() =>
              void navigator.clipboard.writeText(guide.markdown).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              })
            }
          >
            {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy text"}
          </button>
          <button type="button" className={btn} onClick={() => download(`${guide.fileName}.md`, "text/markdown;charset=utf-8", guide.markdown)}>
            <FileCode2 className="size-3.5" /> Download .md
          </button>
          <button
            type="button"
            disabled={making}
            onClick={() => void downloadPdf()}
            className={cn(btn, "bg-forest text-white ring-forest hover:bg-ink hover:ring-ink disabled:opacity-60")}
          >
            {making ? <Loader2 className="size-3.5 animate-spin" /> : <FileDown className="size-3.5" />} Download PDF
          </button>
        </div>
      }
    >
      <style>{GUIDE_CSS}</style>
      <article className="dev-guide" dangerouslySetInnerHTML={{ __html: body }} />
    </PlatformModalShell>
  );
}
