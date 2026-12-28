"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileSignature, Loader2, MessageCircle, Printer } from "lucide-react";
import { PlatformModalShell } from "@/components/platform/PlatformModalShell";
import { buildBusinessContract, downloadFile } from "@/lib/business-contract";
import type { DeliveryBusinessRow } from "@/lib/platform-api";
import { showInfoAlert, showValidationAlert } from "@/lib/sweetalert";

/** Phones can hand a PDF straight to WhatsApp; computers cannot. */
function canShareFiles() {
  if (!window.matchMedia("(pointer: coarse)").matches || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File([""], "a.pdf", { type: "application/pdf" })] });
}

const button = "font-display inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:opacity-60";

/** Draws the PDF's pages as pictures, which works on phones too (they can't show a PDF inside a page). */
async function renderPages(file: File): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
      pages.push(canvas.toDataURL("image/png"));
    }
    return pages;
  } finally {
    void task.destroy();
  }
}

/** A business's finished contract. */
export function ContractPreview({
  business,
  whatsapp,
  onClose,
}: {
  business: DeliveryBusinessRow;
  whatsapp: string;
  onClose: () => void;
}) {
  return (
    <LetterPreview
      title={business.name}
      build={() => buildBusinessContract(business)}
      whatsapp={whatsapp}
      message={`Hello ${business.contactName ?? business.name}, here is your Parcela delivery agreement. Please read it, sign the last page and send it back to us.`}
      onClose={onClose}
    />
  );
}

/** A finished agreement on screen, to read before printing, downloading or sending it. */
export function LetterPreview({
  title,
  build,
  whatsapp,
  message,
  onClose,
}: {
  title: string;
  build: () => Promise<File>;
  /** With a number, the letter can be sent on WhatsApp. */
  whatsapp?: string;
  message?: string;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The contract as it was when opened: what they read is what they download.
  const opened = useRef(build);

  useEffect(() => {
    let open = true;
    void (async () => {
      try {
        const made = await opened.current();
        if (!open) return;
        setFile(made);
        const drawn = await renderPages(made).catch(() => null);
        if (!open) return;
        if (drawn) setPages(drawn);
        else setProblem("The preview could not be shown here. You can still download the contract and read it.");
      } catch (err) {
        if (open) setProblem(err instanceof Error ? err.message : "Could not make the contract. Try again.");
      }
    })();
    return () => {
      open = false;
    };
  }, []);

  async function send() {
    if (!file) return;
    const text = message ?? "";
    const share = canShareFiles();
    if (!share) window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    setSending(true);
    try {
      if (share) await navigator.share({ files: [file], text });
      else {
        downloadFile(file);
        await showInfoAlert({ title: "Attach the contract", text: `WhatsApp is open in a new tab. Attach “${file.name}” from your Downloads, then send.` });
      }
    } catch (err) {
      // Closing the share sheet is not a problem.
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        await showValidationAlert({ title: "Could not send the contract", text: "Press Download, then attach the file in WhatsApp." });
      }
    } finally {
      setSending(false);
    }
  }

  /** Opens the PDF in its own tab, where the browser's Print button is. */
  function print() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (!window.open(url, "_blank")) downloadFile(file);
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  }

  return (
    <PlatformModalShell
      onClose={onClose}
      eyebrow="Contract"
      title={title}
      subtitle="Read it through before you print, download or send it."
      maxWidthClass="max-w-3xl"
      footer={
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          {whatsapp && (
            <button type="button" disabled={!file || sending} onClick={() => void send()} className={`${button} bg-white text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50`}>
              {sending ? <Loader2 className="size-3.5 animate-spin" /> : <MessageCircle className="size-3.5" />} Send on WhatsApp
            </button>
          )}
          <button type="button" disabled={!file} onClick={print} className={`${button} bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50`}>
            <Printer className="size-3.5" /> Print
          </button>
          <button type="button" disabled={!file} onClick={() => file && downloadFile(file)} className={`${button} bg-[#1f7a6c] text-white hover:bg-[#133f3e]`}>
            <Download className="size-3.5" /> Download
          </button>
        </div>
      }
    >
      {problem ? (
        <p role="alert" className="font-body py-10 text-center text-sm text-rose-700">{problem}</p>
      ) : pages ? (
        <div className="space-y-4">
          {pages.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={src} alt={`Contract page ${i + 1} of ${pages.length}`} className="block w-full rounded-lg bg-white shadow-md ring-1 ring-stone-200" />
          ))}
        </div>
      ) : (
        <p role="status" className="font-body flex items-center justify-center gap-2 py-16 text-sm text-stone-500">
          <Loader2 className="size-4 animate-spin" /> Preparing the contract…
        </p>
      )}
    </PlatformModalShell>
  );
}

export function BusinessContractCard({ onPreview }: { onPreview: () => void }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <h3 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
        <FileSignature className="size-4 text-[#1f7a6c]" /> Contract
      </h3>
      <p className="font-body mb-3 mt-0.5 text-xs text-stone-500">
        Filled in with this business&apos;s saved details. Read it first, then download or send it.
      </p>
      <button type="button" onClick={onPreview} className={`${button} bg-[#1f7a6c] text-white hover:bg-[#133f3e]`}>
        <Eye className="size-3.5" /> Preview contract
      </button>
    </div>
  );
}
