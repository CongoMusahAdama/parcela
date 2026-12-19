import type { Metadata } from "next";
import { DeliveryTrackApp } from "@/components/delivery/DeliveryTrackApp";

export const metadata: Metadata = {
  title: "Your delivery · Parcela",
  description: "Follow your Parcela delivery from the shop to your door.",
  robots: { index: false },
};

export default async function TrackDeliveryCode({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <DeliveryTrackApp code={decodeURIComponent(code)} />;
}
