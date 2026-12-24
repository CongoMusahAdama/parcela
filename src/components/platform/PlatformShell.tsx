"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { PlatformSidebar } from "@/components/platform/PlatformSidebar";
import { PlatformDataProvider } from "@/components/platform/PlatformDataContext";
import { PlatformMainView } from "@/components/platform/PlatformMainView";
import { PlatformNavProvider } from "@/components/platform/PlatformNavContext";
import { PlatformOrderBell } from "@/components/platform/PlatformOrderBell";
import { StaffPreloader } from "@/components/staff/StaffPreloader";
import { checkPlatformSession, isSessionEnded, PLATFORM_IDLE_MS, signOutPlatform } from "@/lib/platform-auth";
import { PlatformSetPasswordView } from "@/components/platform/PlatformSetPasswordView";
import { fetchPlatformSession } from "@/lib/platform-api";
import { getPlatformNavItem, PLATFORM_NAV_ITEMS } from "@/lib/platform-nav";
import { prefetchAllPlatformViews } from "@/lib/platform-view-prefetch";
import { platformThemeStyle } from "@/lib/platform-theme";
import { showConfirmDialog, showInfoAlert, showSuccessAlert } from "@/lib/sweetalert";
import { useInactivityLogout } from "@/hooks/use-inactivity-logout";
import { useSessionValidation } from "@/hooks/use-session-validation";
import type { PlatformSession } from "@/types/platform";

/** Last good session for this tab, so a reload shows the page at once while it is re-checked. */
const SESSION_CACHE_KEY = "parcela.platform.session";

function cachedSession(): PlatformSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as PlatformSession) : null;
  } catch {
    return null;
  }
}

function rememberSession(next: PlatformSession | null) {
  try {
    if (next) window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Private mode etc.: just no instant reload.
  }
}

const PlatformSessionContext = createContext<PlatformSession | null>(null);
const PlatformSessionSetterContext = createContext<(next: PlatformSession) => void>(() => undefined);

/** Replace the signed-in account (after changing your name, phone or password). */
export function useSetPlatformSession() {
  return useContext(PlatformSessionSetterContext);
}

export function usePlatformSession() {
  const session = useContext(PlatformSessionContext);
  if (!session) {
    throw new Error("usePlatformSession must be used within PlatformShell");
  }
  return session;
}

function PlatformShellContent({
  mobileNavOpen,
  setMobileNavOpen,
  onSignOut,
}: {
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  onSignOut: () => void | Promise<void>;
}) {
  const navItem = getPlatformNavItem(usePathname());
  return (
    <div
      className="platform-portal flex h-dvh overflow-hidden"
      style={{ ...platformThemeStyle(), background: "var(--platform-canvas)" }}
    >
      <PlatformSidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} onSignOut={onSignOut} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:ml-[280px]">
        <header className="z-30 flex shrink-0 items-center gap-3 border-b border-stone-200 bg-white/95 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-sm md:px-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-xl border border-stone-200 p-2 text-stone-800 md:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-sm font-bold text-stone-900">{navItem?.label ?? "Platform"}</p>
            <p className="font-body truncate text-[11px] text-stone-500">{navItem?.description ?? "Parcela control"}</p>
          </div>
          <PlatformOrderBell />
        </header>

        <div className="operator-portal-scroll relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="relative flex h-full min-h-0 flex-col">
            <PlatformMainView />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlatformShell({ children: _children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSessionState] = useState<PlatformSession | null>(null);
  const setSession = useCallback((next: PlatformSession | null) => {
    rememberSession(next);
    setSessionState(next);
  }, []);
  const [ready, setReady] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useLayoutEffect(() => {
    let cancelled = false;
    // Show the page straight away from this tab's last session; the check below still runs.
    const cached = cachedSession();
    if (cached) {
      setSessionState(cached);
      setReady(true);
    }
    void (async () => {
      // A slow or dropped connection isn't a sign-out: keep the last session and
      // try again; only the server saying the session ended sends you to log in.
      for (let attempt = 0; attempt < 4; attempt++) {
        const current = await checkPlatformSession();
        if (cancelled) return;
        if (current === "offline") {
          if (cached) return;
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        if (current === "ended") break;
        setSession(current);
        setReady(true);
        return;
      }
      if (cancelled) return;
      setSession(null);
      setReady(false);
      router.replace("/platform/login");
    })();
    return () => {
      cancelled = true;
    };
  }, [router, setSession]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!ready) return;
    PLATFORM_NAV_ITEMS.forEach(({ href }) => router.prefetch(href));
    void prefetchAllPlatformViews();
  }, [ready, router]);

  useInactivityLogout({
    enabled: ready && Boolean(session),
    timeoutMs: PLATFORM_IDLE_MS,
    onIdle: async () => {
      await signOutPlatform();
      setSession(null);
      await showInfoAlert({
        title: "Session expired",
        text: "You were signed out after 20 minutes without activity.",
        confirmButtonColor: "#fd7e14",
      });
      router.replace("/platform/login");
    },
  });

  useSessionValidation({
    enabled: ready && Boolean(session),
    // Only a real "session ended" signs you out; a failed check on a bad network is ignored.
    validate: async () => {
      try {
        await fetchPlatformSession();
      } catch (error) {
        if (isSessionEnded(error)) throw error;
      }
    },
    onInvalid: async () => {
      await signOutPlatform();
      setSession(null);
      await showInfoAlert({
        title: "Signed out",
        text: "Your session ended. Sign in again.",
        confirmButtonColor: "#fd7e14",
      });
      router.replace("/platform/login");
    },
  });

  async function handleSignOut() {
    const confirmed = await showConfirmDialog({
      title: "Sign out of platform?",
      text: "You will need your Parcela credentials to return.",
      confirmText: "Sign out",
      cancelText: "Stay signed in",
      icon: "question",
      confirmButtonColor: "#fd7e14",
    });
    if (!confirmed) return;
    await signOutPlatform();
    setSession(null);
    await showSuccessAlert({
      title: "Signed out",
      text: "See you next time.",
      confirmButtonColor: "#fd7e14",
    });
    router.replace("/platform/login");
  }

  if (!ready || !session) {
    return (
      <div
        className="flex h-dvh items-center justify-center"
        style={{
          ...platformThemeStyle(),
          background: "var(--platform-canvas)",
        }}
      >
        <div className="hidden h-full w-[280px] md:block" style={{ background: "var(--platform-header-gradient)" }} />
        <div className="flex flex-1 items-center justify-center">
          <StaffPreloader variant="page" message="Loading platform" />
        </div>
      </div>
    );
  }

  if (session.admin.mustChangePassword) {
    return (
      <PlatformSetPasswordView
        session={session}
        onDone={setSession}
        onSignOut={() => {
          void signOutPlatform().then(() => {
            setSession(null);
            router.replace("/platform/login");
          });
        }}
      />
    );
  }

  const navItem = getPlatformNavItem(pathname);

  return (
    <PlatformSessionSetterContext.Provider value={setSession}>
      <PlatformSessionContext.Provider value={session}>
        <PlatformDataProvider>
          <PlatformNavProvider>
            <PlatformShellContent
              mobileNavOpen={mobileNavOpen}
              setMobileNavOpen={setMobileNavOpen}
              onSignOut={handleSignOut}
            />
          </PlatformNavProvider>
        </PlatformDataProvider>
        <span className="sr-only">{navItem?.label}</span>
      </PlatformSessionContext.Provider>
    </PlatformSessionSetterContext.Provider>
  );
}
