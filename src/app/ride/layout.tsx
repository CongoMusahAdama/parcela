import type { Metadata, Viewport } from "next";
import { InstallFirst } from "@/components/ride/InstallFirst";
import { THEME_BOOT } from "@/components/ride/theme";
import { RideServiceWorker } from "./RideServiceWorker";
import { ThemeWatcher } from "@/components/ride/ThemeSwitch";

export const metadata: Metadata = {
  title: "Ride with Parcela",
  description: "The Parcela rider app.",
  // Rider accounts only: keep it out of search results.
  robots: { index: false, follow: false },
  manifest: "/manifest-rider.webmanifest",
  // "black", not "black-translucent": iPhones blur anything drawn under the clock and battery.
  appleWebApp: { capable: true, statusBarStyle: "black", title: "Parcela Rider" },
  icons: { apple: "/icons/apple-touch-icon.png?v=white" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0e100f",
};

export default function RideLayout({ children }: { children: React.ReactNode }) {
  // Onest for headings too: Syne is too wide for small screens. Syne stays for brand moments (.ride-brand).
  return (
    <div suppressHydrationWarning className="ride-root min-h-dvh bg-[#dfe7e3] font-body text-r-fg antialiased [--font-display:var(--font-onest)]">
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      <RideServiceWorker />
      <ThemeWatcher />
      <InstallFirst>{children}</InstallFirst>
    </div>
  );
}
