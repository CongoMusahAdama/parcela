"use client";

import { useState } from "react";
import { Download, FileSignature, Loader2, MessageCircle } from "lucide-react";
import { buildBusinessContract, downloadFile } from "@/lib/business-contract";
import type { DeliveryBusinessRow } from "@/lib/platform-api";
import { showInfoAlert, showValidationAlert } from "@/lib/sweetalert";

/** Phones can hand a PDF straight to WhatsApp; computers cannot. */
function canShareFiles() {
  if (!window.matchMedia("(pointer: coarse)").matches || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File([""], "a.pdf", { type: "application/pdf" })] });
}

/** Makes the contract with the business's saved details and downloads it. */
export async function downloadContract(business: DeliveryBusinessRow) {
  try {
    downloadFile(await buildBusinessContract(business));
  } catch (err) {
    await showValidationAlert({ title: "Could not make the contract", text: err instanceof Error ? err.message : "Try again." });
  }
}

export function BusinessContractCard({ business, whatsapp }: { business: DeliveryBusinessRow; whatsapp: string }) {
  const [busy, setBusy] = useState<"download" | "send" | null>(null);

  async function download() {
    setBusy("download");
    await downloadContract(business);
    setBusy(null);
  }

  async function send() {
    const text = `Hello ${business.contactName ?? business.name}, here is your Parcela delivery agreement. Please read it, sign the last page and send it back to us.`;
    const share = canShareFiles();
    // Opened before the PDF is made: browsers block windows opened later.
    if (!share) window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    setBusy("send");
    try {
      const file = await buildBusinessContract(business);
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
      setBusy(null);
    }
  }

  const button = "font-display inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60";
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <h3 className="font-display flex items-center gap-2 text-sm font-bold text-stone-900">
        <FileSignature className="size-4 text-[#1f7a6c]" /> Contract
      </h3>
      <p className="font-body mb-3 mt-0.5 text-xs text-stone-500">
        Filled in with this business&apos;s saved details, ready for both sides to sign.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy !== null} onClick={() => void download()} className={`${button} bg-[#1f7a6c] text-white hover:bg-[#133f3e]`}>
          {busy === "download" ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />} Download contract
        </button>
        <button type="button" disabled={busy !== null} onClick={() => void send()} className={`${button} bg-white text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50`}>
          {busy === "send" ? <Loader2 className="size-3.5 animate-spin" /> : <MessageCircle className="size-3.5" />} Send on WhatsApp
        </button>
      </div>
    </div>
  );
}
