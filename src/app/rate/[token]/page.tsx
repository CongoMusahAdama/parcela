import type { Metadata } from "next";
import { RateDeliveryPage } from "@/components/delivery/RateDeliveryPage";

export const metadata: Metadata = {
  title: "Rate your delivery",
  description: "Tell us how your Parcela delivery went.",
  robots: { index: false, follow: false },
};

export default async function RatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <RateDeliveryPage token={decodeURIComponent(token)} />;
}
