"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, UserRound } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { PlatformAuthBrandPanel } from "@/components/platform/PlatformAuthBrandPanel";
import { PlatformAuthField } from "@/components/platform/PlatformAuthField";
import { PlatformInstallButton } from "@/components/platform/PlatformInstallButton";
import { useClientReady } from "@/hooks/use-client-ready";
import {
  PLATFORM_DEMO_EMAIL,
  formatPlatformServerDate,
  getPlatformLoginFailureMessage,
  signInPlatform,
  validatePlatformLoginInput,
} from "@/lib/platform-auth";
import { platformThemeStyle } from "@/lib/platform-theme";
import { showValidationAlert } from "@/lib/sweetalert";

export function PlatformLoginView() {
  const router = useRouter();
  const ready = useClientReady();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Opened from a sign-in link (?phone=...): number filled in, password shown, no saved logins. */
  const [fromLink, setFromLink] = useState(false);

  useEffect(() => {
    router.prefetch("/platform/delivery-overview");
  }, [router]);

  useEffect(() => {
    const phone = new URLSearchParams(window.location.search).get("phone")?.trim() ?? "";
    if (!/^\+?[0-9 ]{9,16}$/.test(phone)) return;
    setEmail(phone);
    setShowPassword(true);
    setFromLink(true);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    // Send what is in the boxes: text typed while the page loads, or filled in by
    // the browser, may not have reached our state.
    const fields = e.currentTarget.elements;
    const loginValue = (fields.namedItem("platform-login") as HTMLInputElement | null)?.value ?? email;
    const passwordValue = (fields.namedItem("platform-password") as HTMLInputElement | null)?.value ?? password;
    setEmail(loginValue);
    setPassword(passwordValue);

    const validationMessage = validatePlatformLoginInput(loginValue, passwordValue);
    if (validationMessage) {
      await showValidationAlert({
        title: "Check your sign-in details",
        text: validationMessage,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await signInPlatform(loginValue, passwordValue);
      router.replace("/platform/delivery-overview");
    } catch (error) {
      await showValidationAlert({
        title: "Unable to sign in",
        text: getPlatformLoginFailureMessage(error),
      });
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="flex min-h-dvh items-center justify-center px-3 py-4 sm:px-6 sm:py-6"
      style={{ ...platformThemeStyle(), background: "#f5f5f4" }}
    >
      <div className="flex w-full max-w-[1040px] flex-row overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-[0_28px_72px_-20px_rgb(28_25_23_/_0.18)] lg:min-h-[720px]">
        {/* The brand panel needs room: phones and tablets get just the form. */}
        <aside className="hidden w-[48%] shrink-0 border-r border-stone-200 bg-white lg:block">
          <PlatformAuthBrandPanel />
        </aside>

        <section className="relative flex flex-1 flex-col justify-center overflow-hidden bg-white px-5 py-10 sm:px-10 sm:py-14 lg:min-h-[720px] lg:px-14 lg:py-16">
          <div className="relative mx-auto w-full max-w-[400px]">
            <div className="flex flex-col items-center text-center">
              <Logo size="lg" className="justify-center" />
              <p
                className="font-display mt-4 text-[10px] font-bold uppercase tracking-[0.22em]"
                style={{ color: "var(--platform-orange)" }}
              >
                Platform access
              </p>
              <h2 className="font-display mt-2 text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
                Sign in to Parcela
              </h2>
              <p className="font-body mt-2 text-xs text-stone-500 sm:text-sm">
                {ready ? formatPlatformServerDate() : "\u00a0"}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <PlatformAuthField
                id="platform-login"
                label="Email or phone number"
                type="text"
                value={email}
                onChange={setEmail}
                placeholder="you@parcela.app or 024 123 4567"
                icon={UserRound}
                autoComplete={fromLink ? "off" : "username"}
              />
              <PlatformAuthField
                id="platform-password"
                label="Password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={setPassword}
                placeholder="Enter your password"
                icon={Lock}
                autoComplete={fromLink ? "off" : "current-password"}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="font-body rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:text-stone-900"
                  >
                    {showPassword ? "hide" : "show"}
                  </button>
                }
              />

              <button
                type="submit"
                disabled={!ready || isSubmitting}
                className="font-display mt-1 w-full min-h-[52px] rounded-xl text-sm font-bold uppercase tracking-wider text-white shadow-[0_8px_24px_rgb(253_126_20_/_0.32)] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                style={{ background: "var(--platform-orange)" }}
              >
                {isSubmitting ? "Signing in…" : "Sign in"}
              </button>
            </form>

            <PlatformInstallButton />

            <p className="font-body mt-4 text-center text-xs leading-relaxed text-stone-500">
              Parcela team only. Got a temporary password? Sign in with it and you&apos;ll choose your
              own straight away.
            </p>

            <p className="font-body mt-4 text-center text-[10px] leading-relaxed text-stone-400">
              © {ready ? new Date().getFullYear() : 2026} Parcela · Platform
            </p>

            {process.env.NODE_ENV === "development" && (
              <div className="mt-4 rounded-xl border border-dashed border-stone-200 bg-stone-50 px-3 py-3">
                <p className="font-display text-center text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  UI preview
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(PLATFORM_DEMO_EMAIL);
                    const demo = process.env.NEXT_PUBLIC_PLATFORM_DEMO_PASSWORD?.trim() ?? "";
                    if (demo) setPassword(demo);
                  }}
                  className="font-body mt-2 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-left text-[10px] text-stone-600 transition-colors hover:border-[var(--platform-orange)]/40 hover:text-stone-900"
                >
                  <span className="font-semibold text-stone-900">Fill demo email</span>
                  <span className="mt-0.5 block font-mono text-stone-500">
                    {PLATFORM_DEMO_EMAIL}
                    {process.env.NEXT_PUBLIC_PLATFORM_DEMO_PASSWORD
                      ? " · password from env"
                      : " · any 8+ char password works in UI mode"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
