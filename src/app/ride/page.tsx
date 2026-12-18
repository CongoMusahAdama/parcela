import type { Metadata } from "next";
import { RiderLive } from "@/components/ride/live/RiderLive";

export const metadata: Metadata = {
  title: "Parcela Rider",
  robots: { index: false, follow: false },
};

/** The rider app: real accounts, applications, orders and wallet. */
export default function RidePage() {
  return (
    <div className="flex h-dvh justify-center bg-[#0b0d0c]">
      <div className="h-full w-full max-w-[460px] overflow-hidden bg-r-app">
        <RiderLive />
      </div>
    </div>
  );
}
