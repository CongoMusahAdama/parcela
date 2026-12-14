import type { Metadata } from "next";
import { RiderCheckPage } from "@/components/delivery/RiderCheckPage";

export const metadata: Metadata = {
  title: "Check a rider · Parcela",
  description: "Is this a Parcela rider? Scan from the rider's ID card.",
  robots: { index: false },
};

export default async function RiderCheckCode({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <RiderCheckPage code={decodeURIComponent(code)} />;
}
