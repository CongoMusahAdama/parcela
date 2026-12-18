import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Onest, Syne } from "next/font/google";
import { AppChrome } from "@/components/ui/AppChrome";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-syne",
  display: "swap",
  adjustFontFallback: true,
});

const onest = Onest({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-onest",
  display: "swap",
  adjustFontFallback: true,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.useparcela.com"),
  title: {
    default: "Parcela | Same-day delivery service in Ghana",
    template: "%s · Parcela",
  },
  description:
    "Parcela is a delivery service for businesses and online sellers in Ghana. We pick up from your shop or home and deliver to your customer's door, with live tracking. From GHS 20 in Sekondi-Takoradi.",
  keywords: [
    "delivery service Ghana",
    "dispatch rider Takoradi",
    "same-day delivery Sekondi-Takoradi",
    "parcel delivery Ghana",
    "delivery for online sellers",
    "Parcela",
  ],
  applicationName: "Parcela",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Parcela",
    url: "https://www.useparcela.com",
    title: "Parcela | Same-day delivery service in Ghana",
    description:
      "We pick up from your shop or home and deliver to your customer's door, with live tracking. Book on our website or WhatsApp.",
    locale: "en_GH",
  },
  twitter: {
    card: "summary",
    title: "Parcela | Same-day delivery service in Ghana",
    description: "Pick up from your shop, delivered to your customer's door, with live tracking.",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Parcela",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0d9488",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${onest.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh overflow-x-hidden font-body text-foreground antialiased">
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}
