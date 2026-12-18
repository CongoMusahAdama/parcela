import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Ride with Parcela",
  description: "The Parcela rider app.",
  // Design preview with sample data: keep it out of search results.
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Parcela Rider" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#133f3e",
};

export default function RideLayout({ children }: { children: React.ReactNode }) {
  // Onest for headings too: Syne is too wide for small screens. Syne stays for brand moments (.ride-brand).
  return <div className="min-h-dvh bg-[#dfe7e3] font-body text-r-fg antialiased [color-scheme:dark] [--font-display:var(--font-onest)]">{children}</div>;
}
