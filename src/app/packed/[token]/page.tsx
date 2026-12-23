import type { Metadata } from "next";
import { PackedOrderPage } from "@/components/delivery/PackedOrderPage";

export const metadata: Metadata = {
  title: "Order packed? Call a rider",
  description: "Tell Parcela the order is packed so a rider comes to collect it.",
  robots: { index: false, follow: false },
};

export default async function PackedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PackedOrderPage token={decodeURIComponent(token)} />;
}
