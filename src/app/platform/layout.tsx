import type { Metadata } from "next";
import { OnlinePortalGuard } from "@/components/operator/OnlinePortalGuard";

export const metadata: Metadata = {
  title: {
    default: "Parcela Platform",
    template: "%s — Parcela Platform",
  },
  description: "Parcela internal platform for onboarding and supporting transport services.",
  // Installable as "Parcela Orders" (push alerts + icon badge for new deliveries).
  manifest: "/manifest-platform.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Parcela Orders",
  },
};

export default function PlatformRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="platform-portal min-h-dvh w-full bg-[#fafaf9] font-body text-stone-900">
      <OnlinePortalGuard />
      {children}
    </div>
  );
}
