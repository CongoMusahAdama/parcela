"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { PlatformAuthField } from "@/components/platform/PlatformAuthField";
import { changePlatformPasswordApi } from "@/lib/platform-api";
import { validateNewPlatformPassword } from "@/lib/platform-auth";
import { platformThemeStyle } from "@/lib/platform-theme";
import type { PlatformSession } from "@/types/platform";

/**
 * Shown after signing in with a temporary password: nothing else opens until
 * they choose their own (the API refuses other requests too).
 */
export function PlatformSetPasswordView({
  session,
  onDone,
  onSignOut,
}: {
  session: PlatformSession;
  onDone: (next: PlatformSession) => void;
  onSignOut: () => void;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = !current ? "Enter the temporary password you were sent." : validateNewPlatformPassword(next, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onDone(await changePlatformPasswordApi(current, next));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your password. Try again.");
      setSaving(false);
    }
  }

  const toggle = (
    <button
      type="button"
      onClick={() => setShow((v) => !v)}
      className="font-body rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:text-stone-900"
    >
      {show ? "hide" : "show"}
    </button>
  );

  return (
    <div
      className="flex min-h-dvh items-center justify-center px-3 py-6 sm:px-6"
      style={{ ...platformThemeStyle(), background: "#f5f5f4" }}
    >
      <div className="w-full max-w-[440px] rounded-2xl border border-stone-200/80 bg-white px-5 py-8 shadow-[0_28px_72px_-20px_rgb(28_25_23_/_0.18)] sm:px-9 sm:py-10">
        <div className="flex flex-col items-center text-center">
          <Logo size="lg" className="justify-center" />
          <span className="mt-5 flex size-11 items-center justify-center rounded-2xl bg-[#dcf3d9] text-[#1f7a6c]">
            <ShieldCheck className="size-5" />
          </span>
          <h1 className="font-display mt-3 text-xl font-bold tracking-tight text-stone-900">Choose your own password</h1>
          <p className="font-body mt-2 text-sm leading-relaxed text-stone-500">
            Welcome, {session.admin.displayName.split(" ")[0]}. You signed in with a temporary password. Pick one only
            you know before you continue.
          </p>
        </div>

        <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-4" noValidate>
          <PlatformAuthField
            id="temp-password"
            label="Temporary password"
            type={show ? "text" : "password"}
            value={current}
            onChange={setCurrent}
            placeholder="From your SMS or WhatsApp"
            icon={KeyRound}
            autoComplete="current-password"
            trailing={toggle}
          />
          <PlatformAuthField
            id="new-password"
            label="New password"
            type={show ? "text" : "password"}
            value={next}
            onChange={setNext}
            placeholder="8+ characters, letters and numbers"
            icon={Lock}
            autoComplete="new-password"
          />
          <PlatformAuthField
            id="confirm-password"
            label="New password again"
            type={show ? "text" : "password"}
            value={confirm}
            onChange={setConfirm}
            placeholder="Type it again"
            icon={Lock}
            autoComplete="new-password"
          />

          {error && <p className="font-body rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="font-display inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1f7a6c] text-sm font-bold uppercase tracking-wider text-white hover:bg-[#133f3e] disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save and continue
          </button>
        </form>

        <button
          type="button"
          onClick={onSignOut}
          className="font-body mx-auto mt-4 block text-xs font-medium text-stone-500 underline-offset-2 hover:text-stone-900 hover:underline"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
