"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SplashGateProvider } from "@/components/brand/SplashGate";
import { SplashScreen } from "@/components/brand/SplashScreen";
import { MobileAppFrame } from "@/components/ui/MobileAppFrame";

export function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWebPortal =
    pathname?.startsWith("/staff") ||
    pathname?.startsWith("/lead") ||
    pathname?.startsWith("/portal") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/platform") ||
    pathname?.startsWith("/ride");

  /** Marketing homepage is full-width; send/track keep the phone-app frame. */
  const isMarketingHome =
    pathname === "/" ||
    pathname === "/book" ||
    pathname === "/d" ||
    pathname?.startsWith("/d/") ||
    pathname === "/r" ||
    pathname?.startsWith("/r/") ||
    pathname?.startsWith("/shop/") ||
    pathname?.startsWith("/works-with");

  if (isWebPortal || isMarketingHome) {
    return <>{children}</>;
  }

  return (
    <MobileAppFrame>
      <SplashGateProvider>
        <SplashScreen />
        {children}
      </SplashGateProvider>
    </MobileAppFrame>
  );
}
