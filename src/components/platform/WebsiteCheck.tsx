"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Globe, Loader2, XCircle } from "lucide-react";
import { checkWebsiteApi, type WebsiteCheckResult } from "@/lib/platform-api";
import { cn } from "@/lib/utils";

const TONE = {
  active: { icon: CheckCircle2, box: "border-emerald-200 bg-emerald-50 text-emerald-900", label: "Active" },
  warning: { icon: AlertTriangle, box: "border-amber-200 bg-amber-50 text-amber-900", label: "Check this" },
  down: { icon: XCircle, box: "border-rose-200 bg-rose-50 text-rose-900", label: "Not working" },
} as const;

/** Opens the website from our server and remembers the answer for the address checked. */
export function useWebsiteCheck() {
  const [state, setState] = useState<{ address: string; result: WebsiteCheckResult | null; error: string | null } | null>(null);
  const [checking, setChecking] = useState(false);
  const latest = useRef("");

  async function check(input: string): Promise<WebsiteCheckResult | null> {
    const address = input.trim();
    latest.current = address;
    if (!address) {
      setState(null);
      return null;
    }
    if (state?.address === address && state.result) return state.result;
    setChecking(true);
    let result: WebsiteCheckResult | null = null;
    let error: string | null = null;
    try {
      result = await checkWebsiteApi(address);
    } catch (err) {
      error = err instanceof Error ? err.message : "Could not check the website.";
    }
    if (latest.current === address) {
      setState({ address, result, error });
      setChecking(false);
    }
    return result;
  }

  return { state, checking, check };
}

export function WebsiteCheckField({
  value,
  onChange,
  website,
  fieldClass,
}: {
  value: string;
  onChange: (value: string) => void;
  website: ReturnType<typeof useWebsiteCheck>;
  fieldClass: string;
}) {
  const { state, checking, check } = website;
  const current = state?.address === value.trim() ? state : null;
  const result = current?.result;
  const tone = result ? TONE[result.result] : null;

  return (
    <div>
      <div className="flex gap-2">
        <input
          className={fieldClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => void check(value)}
          inputMode="url"
          autoCapitalize="none"
          maxLength={240}
          placeholder="e.g. amasboutique.com"
          aria-label="Website address"
        />
        <button
          type="button"
          disabled={checking || !value.trim()}
          onClick={() => void check(value)}
          className="font-display inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700 hover:border-stone-400 disabled:opacity-50"
        >
          {checking ? <Loader2 className="size-3.5 animate-spin" /> : <Globe className="size-3.5" />}
          {checking ? "Checking…" : "Check"}
        </button>
      </div>
      <div aria-live="polite">
        {!checking && result && tone && (
          <div className={cn("mt-2 flex items-start gap-2 rounded-xl border px-3 py-2.5", tone.box)}>
            <tone.icon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-body text-xs">
                <b className="font-semibold">{tone.label}.</b> {result.message}
              </p>
              {(result.title || result.platform) && (
                <p className="font-body mt-0.5 break-words text-[11px] opacity-80">
                  {[result.title && `“${result.title}”`, result.platform && `Built with ${result.platform}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {result.result !== "down" && (
                <p className="font-body mt-1 text-[11px]">
                  <a
                    href={result.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                  >
                    Open it <ExternalLink className="size-3" />
                  </a>{" "}
                  and check that the name and products match this business.
                </p>
              )}
            </div>
          </div>
        )}
        {!checking && current?.error && <p className="font-body mt-2 text-xs text-rose-700">{current.error}</p>}
      </div>
    </div>
  );
}
