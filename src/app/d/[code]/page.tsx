import type { Metadata } from "next";
import { DeliveryTrackPage } from "@/components/delivery/DeliveryTrackPage";

export const metadata: Metadata = {
  title: "Your delivery · Parcela",
  description: "Follow your Parcela delivery from the shop to your door.",
  robots: { index: false },
};

export default async function TrackDeliveryCode({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <DeliveryTrackPage code={decodeURIComponent(code)} />;
}
