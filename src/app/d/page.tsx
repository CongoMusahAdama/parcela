import type { Metadata } from "next";
import { TrackEntryView } from "@/components/track/TrackEntryView";

export const metadata: Metadata = {
  title: "Track a delivery · Parcela",
  description: "Enter your Parcela tracking code to follow your delivery.",
};

export default function TrackDeliveryEntry() {
  return <TrackEntryView />;
}
