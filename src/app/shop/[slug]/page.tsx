import type { Metadata } from "next";
import { ShopBookingPage } from "@/components/delivery/ShopBookingPage";

export const metadata: Metadata = {
  title: "Deliver with Parcela",
  description: "Get your order delivered in Sekondi-Takoradi. Tell us where it goes and see the price.",
  robots: { index: false },
};

export default async function ShopBooking({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ShopBookingPage slug={decodeURIComponent(slug)} />;
}
