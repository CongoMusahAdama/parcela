import type { Metadata } from "next";
import { RiderCheckPage } from "@/components/delivery/RiderCheckPage";

export const metadata: Metadata = {
  title: "Check a rider · Parcela",
  description: "Check that a rider really delivers for Parcela before you hand over a parcel.",
};

export default function RiderCheckEntry() {
  return <RiderCheckPage />;
}
