import type { Metadata } from "next";
import { DeliveryTrackPage } from "@/components/delivery/DeliveryTrackPage";

export const metadata: Metadata = {
  title: "Track a delivery · Parcela",
  description: "Enter your Parcela tracking code to follow your delivery in Sekondi-Takoradi.",
};

export default function TrackDeliveryEntry() {
  return <DeliveryTrackPage />;
}
