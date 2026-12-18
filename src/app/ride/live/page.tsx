import type { Metadata } from "next";
import { RiderLive } from "@/components/ride/live/RiderLive";

export const metadata: Metadata = {
  title: "Parcela Rider",
  robots: { index: false, follow: false },
  // Installing from here opens the real app, not the preview.
  manifest: "/manifest-rider.webmanifest?start=live",
};

/** The real rider app (accounts, application, orders). /ride keeps the sample-data preview for now. */
export default function RiderLivePage() {
  return (
    <div className="flex h-dvh justify-center bg-[#0b0d0c]">
      <div className="h-full w-full max-w-[460px] overflow-hidden bg-r-app">
        <RiderLive />
      </div>
    </div>
  );
}
