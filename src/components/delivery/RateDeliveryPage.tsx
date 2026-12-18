"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Loader2, Star } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  fetchDeliveryRating,
  sendDeliveryRating,
  type PublicDeliveryRating,
} from "@/lib/delivery-tracking";
import { WHATSAPP_DISPLAY, whatsappLink } from "@/lib/landing-contact";
import { cn } from "@/lib/utils";

const LABELS = ["", "Very poor", "Poor", "Okay", "Good", "Excellent"];

export function RateDeliveryPage({ token }: { token: string }) {
  const [info, setInfo] = useState<PublicDeliveryRating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [reporting, setReporting] = useState(false);
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetchDeliveryRating(token)
      .then(setInfo)
      .catch((e) => setError(e instanceof ApiError ? e.message : "We couldn't open this rating link."));
  }, [token]);

  async function submit() {
    if (!stars) return;
    setSending(true);
    setError(null);
    try {
      await sendDeliveryRating(token, {
        stars,
        comment: comment.trim() || undefined,
        problem: reporting ? problem.trim() || undefined : undefined,
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "We couldn't send your rating. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="landing-site flex min-h-dvh flex-col items-center bg-[#f3f8f2] px-4 py-10 text-foreground">
      <div className="flex items-center gap-2">
        <Image src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-lg" />
        <span className="text-lg font-semibold text-[#123c35]">Parcela</span>
      </div>

      <main className="mt-6 w-full max-w-md rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        {!info && !error && (
          <div className="flex justify-center py-12 text-[#123c35]/60">
            <Loader2 className="size-6 animate-spin" aria-label="Loading" />
          </div>
        )}

        {error && !info && <p className="py-8 text-center text-sm text-rose-700">{error}</p>}

        {info && (done || info.rated) && (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
            <h1 className="mt-3 text-xl font-semibold text-[#123c35]">Thank you!</h1>
            <p className="mt-2 text-sm text-[#123c35]/70">
              {done && reporting && problem.trim()
                ? "We've got your report and will call you soon."
                : "Your rating helps us keep deliveries great."}
            </p>
          </div>
        )}

        {info && !done && !info.rated && (
          <>
            <p className="text-xs font-semibold tracking-wide text-[#123c35]/50 uppercase">
              Order {info.reference}
            </p>
            <h1 className="mt-1 text-xl font-semibold text-[#123c35]">How was your delivery?</h1>
            <p className="mt-1 text-sm text-[#123c35]/70">
              From {info.businessName}
              {info.riderFirstName ? `, delivered by ${info.riderFirstName}` : ""}.
            </p>

            <div className="mt-6 flex justify-center gap-2" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={stars === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  onClick={() => setStars(n)}
                  className="rounded-full p-1 transition active:scale-95"
                >
                  <Star
                    className={cn(
                      "size-10",
                      n <= stars ? "fill-amber-400 text-amber-400" : "text-[#123c35]/20",
                    )}
                  />
                </button>
              ))}
            </div>
            <p className="mt-1 h-5 text-center text-sm font-medium text-[#123c35]/70">{LABELS[stars]}</p>

            <label className="mt-5 block text-sm font-medium text-[#123c35]">
              Anything to add? (optional)
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
                rows={3}
                className="mt-1.5 w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </label>

            <label className="mt-4 flex items-center gap-2 text-sm text-[#123c35]">
              <input
                type="checkbox"
                checked={reporting}
                onChange={(e) => setReporting(e.target.checked)}
                className="size-4 accent-emerald-600"
              />
              Report a problem with this delivery
            </label>
            {reporting && (
              <textarea
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="What went wrong? We'll call you."
                className="mt-2 w-full rounded-xl border border-rose-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            )}

            {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}

            <button
              type="button"
              disabled={!stars || sending}
              onClick={submit}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#123c35] font-semibold text-white disabled:opacity-40"
            >
              {sending && <Loader2 className="size-4 animate-spin" />}
              Send rating
            </button>
          </>
        )}
      </main>

      <p className="mt-6 text-center text-sm text-[#123c35]/70">
        Need help?{" "}
        <a href={whatsappLink("Hello Parcela, I need help with my delivery.")} className="font-semibold underline">
          WhatsApp {WHATSAPP_DISPLAY}
        </a>
      </p>
    </div>
  );
}
