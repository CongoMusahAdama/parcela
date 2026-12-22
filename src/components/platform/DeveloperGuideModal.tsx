"use client";

import { useMemo, useState } from "react";
import { BookOpenText, Check, Copy, Download, FileCode2, Printer } from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { buildDeveloperGuide, guideToHtmlBody, guideToHtmlPage, GUIDE_CSS } from "@/lib/developer-guide";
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

/** The guide for whoever connects this business: its developer, or the owner when no developer is needed. */
export function DeveloperGuideModal({ business, onClose }: { business: DeliveryBusinessRow; onClose: () => void }) {
  const guide = useMemo(() => buildDeveloperGuide(business, origin()), [business]);
  const body = useMemo(() => guideToHtmlBody(guide.markdown), [guide]);
  const [copied, setCopied] = useState(false);

  function print() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(guideToHtmlPage(guide));
    w.document.close();
    w.focus();
    window.setTimeout(() => w.print(), 300);
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow={guide.forDeveloper ? "Developer guide" : "Setup guide"}
      title={business.name}
      subtitle={
        guide.forDeveloper
          ? "Send this to their developer. It has no order key: send the key separately."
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
          <button type="button" className={btn} onClick={() => download(`${guide.fileName}.html`, "text/html;charset=utf-8", guideToHtmlPage(guide))}>
            <Download className="size-3.5" /> Download page
          </button>
          <button
            type="button"
            onClick={print}
            className={cn(btn, "bg-forest text-white ring-forest hover:bg-ink hover:ring-ink")}
          >
            <Printer className="size-3.5" /> Print / PDF
          </button>
        </div>
      }
    >
      <style>{GUIDE_CSS}</style>
      <article className="dev-guide" dangerouslySetInnerHTML={{ __html: body }} />
    </PlatformModalShell>
  );
}
