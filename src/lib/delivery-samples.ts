import type { DeliveryBusinessRow, DeliveryOrderRow, DeliveryRiderRow, DeliveryStatus } from "@/lib/platform-api";

/* Made-up data for previewing the platform pages (localhost, or "Show samples").
   Nothing here is saved; buttons only change the preview. */

type PaymentKeys =
  | "price"
  | "paymentStatus"
  | "paymentMethod"
  | "paidAt"
  | "commissionPercent"
  | "parcelaShare"
  | "riderShare"
  | "riderPaidAt";

export const SAMPLE_COMMISSION = 20;

/** Delivered and on-the-way orders are paid; the oldest delivered one is already paid out to the rider. */
function samplePayment(
  row: { status: DeliveryStatus; estimateHigh: number | null; createdAt: string },
  i: number,
  ago: (min: number) => string,
  hasRider: boolean,
): Pick<DeliveryOrderRow, PaymentKeys> {
  const price = row.status === "new" ? null : (row.estimateHigh ?? 30);
  const paid = hasRider && (row.status === "delivered" || row.status === "picked_up");
  const parcelaShare = paid && price ? Math.round(price * SAMPLE_COMMISSION) / 100 : null;
  return {
    price,
    paymentStatus: paid ? "paid" : "unpaid",
    paymentMethod: paid ? (i % 2 ? "cash" : "momo") : null,
    paidAt: paid ? ago(30 + i) : null,
    commissionPercent: paid ? SAMPLE_COMMISSION : null,
    parcelaShare,
    riderShare: paid && price && parcelaShare != null ? price - parcelaShare : null,
    riderPaidAt: paid && row.status === "delivered" ? ago(10) : null,
  };
}

/** Made-up orders to preview the page. Never saved; status buttons only change them locally. */
export function buildSampleOrders(): DeliveryOrderRow[] {
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const base = { city: "Sekondi-Takoradi", alertsSent: 1, updatedBy: null, source: "book", businessId: null, externalRef: null };
  type SampleInput = Omit<
    DeliveryOrderRow,
    "city" | "alertsSent" | "updatedBy" | "source" | "businessId" | "externalRef" | "updatedAt" | "pickupCode" | "trackUrl" | "timeline" | "riderName" | "riderPhone" | "riderAssignedAt" | PaymentKeys
  > & { updatedMin: number };
  const rows: SampleInput[] = [
    { id: "s1", reference: "PD-7K3QX2", status: "new", businessName: "Ama's Boutique", businessPhone: "024 412 7781", pickupArea: "Market Circle", pickupAddress: "Shop 14, opposite GCB", customerName: "Esi Mensah", customerPhone: "055 903 1124", dropoffArea: "Anaji", dropoffAddress: "Anaji Estates, blue gate near the church", item: "2 dresses", size: "small", notes: "Call before you arrive", estimateLow: 25, estimateHigh: 30, createdAt: ago(3), updatedMin: 3 },
    { id: "s2", reference: "PD-M8RT4H", status: "new", businessName: "Kofi's Kitchen", businessPhone: "020 118 5530", pickupArea: "Beach Road", pickupAddress: "Kofi's Kitchen, near the lighthouse", customerName: "Yaw Boateng", customerPhone: "024 667 2209", dropoffArea: "Effia", dropoffAddress: "Effia Nkwanta, house 23", item: "Jollof and chicken (2 packs)", size: "medium", notes: "Hot food, please hurry", estimateLow: 30, estimateHigh: 35, createdAt: ago(11), updatedMin: 11 },
    { id: "s3", reference: "PD-Q2VX9C", status: "confirmed", businessName: "TechHub Gadgets", businessPhone: "050 774 3321", pickupArea: "Airport Ridge", pickupAddress: "TechHub, Airport Ridge shopping row", customerName: "Abena Owusu", customerPhone: "026 330 8812", dropoffArea: "Sekondi", dropoffAddress: "European Town, near the naval base", item: "Phone + charger", size: "small", notes: null, estimateLow: 35, estimateHigh: 40, createdAt: ago(42), updatedMin: 30 },
    { id: "s4", reference: "PD-H5NW7E", status: "picked_up", businessName: "Glow Beauty Store", businessPhone: "027 551 0094", pickupArea: "Tanokrom", pickupAddress: "Glow Beauty, Tanokrom junction", customerName: "Kwame Asante", customerPhone: "059 120 4471", dropoffArea: "Kwesimintsim", dropoffAddress: "Kwesimintsim Zongo, yellow house", item: "Hair products box", size: "medium", notes: null, estimateLow: 30, estimateHigh: 35, createdAt: ago(75), updatedMin: 20 },
    { id: "s5", reference: "PD-B4JD6R", status: "picked_up", businessName: "Mama Esi Provisions", businessPhone: "024 008 6612", pickupArea: "Kojokrom", pickupAddress: "Kojokrom market, stall 6", customerName: "Akosua Darko", customerPhone: "020 774 9013", dropoffArea: "Apremdo", dropoffAddress: "Apremdo new site, behind the school", item: "Carton of provisions", size: "large", notes: "Heavy, needs a box on the bike", estimateLow: 50, estimateHigh: 50, createdAt: ago(95), updatedMin: 45 },
    { id: "s6", reference: "PD-T9CF3K", status: "delivered", businessName: "Ama's Boutique", businessPhone: "024 412 7781", pickupArea: "Market Circle", pickupAddress: "Shop 14, opposite GCB", customerName: "Adwoa Quaye", customerPhone: "054 221 6670", dropoffArea: "Fijai", dropoffAddress: "Fijai, near the polytechnic gate", item: "Handbag", size: "small", notes: null, estimateLow: 30, estimateHigh: 35, createdAt: ago(180), updatedMin: 120 },
    { id: "s7", reference: "PD-W6ZP8L", status: "cancelled", businessName: "Kofi's Kitchen", businessPhone: "020 118 5530", pickupArea: "Beach Road", pickupAddress: "Kofi's Kitchen, near the lighthouse", customerName: "Nana Yeboah", customerPhone: "024 990 1187", dropoffArea: "Essikado", dropoffAddress: "Essikado, off the main road", item: "Waakye (1 pack)", size: "small", notes: "Customer cancelled", estimateLow: 40, estimateHigh: 45, createdAt: ago(240), updatedMin: 230 },
  ];
  const order: DeliveryStatus[] = ["new", "confirmed", "picked_up", "delivered"];
  const riders = [
    { riderName: "Kwabena Asare", riderPhone: "024 555 0192" },
    { riderName: "Yaw Ofori", riderPhone: "020 448 7713" },
  ];
  // Glow Beauty's order arrived from their own website (BigM built it).
  const fromWebsite: Record<string, { source: string; businessId: string; externalRef: string }> = {
    s4: { source: "website", businessId: "b4", externalRef: "1042" },
  };
  return rows.map(({ updatedMin, ...row }, i) => {
    const reached = row.status === "cancelled" ? ["new", "cancelled"] : order.slice(0, order.indexOf(row.status) + 1);
    const hasRider = row.status !== "new" && row.status !== "cancelled";
    const rider = hasRider ? riders[i % riders.length]! : null;
    return {
      ...base,
      ...row,
      ...fromWebsite[row.id],
      pickupCode: String(4821 + i * 1337).slice(-4),
      trackUrl: `${typeof window === "undefined" ? "" : window.location.origin}/d/${row.reference}`,
      timeline: (reached as DeliveryStatus[]).map((status, k) => ({
        status,
        at: k === 0 ? row.createdAt : ago(Math.max(1, updatedMin - (reached.length - 1 - k) * 10)),
      })),
      riderName: rider?.riderName ?? null,
      riderPhone: rider?.riderPhone ?? null,
      riderAssignedAt: rider ? ago(updatedMin + 5) : null,
      ...samplePayment(row, i, ago, rider !== null),
      updatedAt: ago(updatedMin),
    };
  });
}


export function buildSampleBusinesses(): DeliveryBusinessRow[] {
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const base = { email: null, notes: null, storeLink: null, hasOrderKey: true, orderKeyHint: "m4Pz", orderKeyCreatedAt: ago(6), lastOrderAt: null };
  return [
    { ...base, bookingSlug: "amas-boutique", id: "b1", name: "Ama's Boutique", contactName: "Ama Owusu", phone: "024 412 7781", area: "Market Circle", address: "Shop 14, opposite GCB", setupType: "instagram", status: "live", checklist: ["pickup", "payment", "ig-link", "ig-bio", "test-order", "go-live"], storeLink: "@amasboutique.gh", liveAt: ago(12), createdAt: ago(20), updatedAt: ago(12) },
    { ...base, bookingSlug: "kofis-kitchen", id: "b2", name: "Kofi's Kitchen", contactName: "Kofi Mensah", phone: "020 118 5530", area: "Beach Road", address: "Near the lighthouse", setupType: "whatsapp", status: "live", checklist: ["pickup", "payment", "wa-save", "wa-format", "wa-book", "test-order", "go-live"], liveAt: ago(8), createdAt: ago(10), updatedAt: ago(8) },
    { ...base, bookingSlug: "techhub-gadgets", id: "b3", name: "TechHub Gadgets", contactName: "Selasi Agbo", phone: "050 774 3321", area: "Airport Ridge", address: "Airport Ridge shopping row", setupType: "shopify-woocommerce", status: "setting_up", checklist: ["pickup", "payment", "store-link", "store-send"], storeLink: "techhubgh.myshopify.com", liveAt: null, createdAt: ago(4), updatedAt: ago(1) },
    { ...base, bookingSlug: "glow-beauty-store", id: "b4", name: "Glow Beauty Store", contactName: "Efua Arthur", phone: "027 551 0094", area: "Tanokrom", address: "Tanokrom junction", setupType: "your-website", status: "setting_up", checklist: ["pickup", "site-checkout"], storeLink: "glowbeauty.com.gh", lastOrderAt: ago(0.05), liveAt: null, createdAt: ago(6), updatedAt: ago(2) },
    { ...base, bookingSlug: "mama-esi-provisions", id: "b5", name: "Mama Esi Provisions", contactName: "Esi Quansah", phone: "024 008 6612", area: "Kojokrom", address: "Kojokrom market, stall 6", setupType: "sms-alerts", status: "live", checklist: ["pickup", "payment", "sms-number", "sms-on", "sms-test", "test-order", "go-live"], liveAt: ago(15), createdAt: ago(18), updatedAt: ago(15) },
    { ...base, bookingSlug: "takoradi-phone-repairs", id: "b6", name: "Takoradi Phone Repairs", contactName: "Nii Lartey", phone: "055 210 7788", area: "Effia", address: null, setupType: "whatsapp", status: "lead", checklist: [], liveAt: null, createdAt: ago(1), updatedAt: ago(1), notes: "Called on Monday, wants a demo" },
  ];
}

/** Sample riders. Kwabena and Yaw match the riders on the sample orders. */
export function buildSampleRiders(): DeliveryRiderRow[] {
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const base = { photo: null, notes: null, emergencyName: null, emergencyPhone: null };
  return [
    { ...base, id: "r1", code: "PR-0001", name: "Kwabena Asare", phone: "024 555 0192", area: "Market Circle", ghanaCard: "GHA-712345678-9", bikePlate: "WR 2231-21", bikeModel: "Honda Ace 125", emergencyName: "Akua Asare", emergencyPhone: "024 300 1188", status: "active", createdAt: ago(40), updatedAt: ago(3) },
    { ...base, id: "r2", code: "PR-0002", name: "Yaw Ofori", phone: "020 448 7713", area: "Tanokrom", ghanaCard: "GHA-723456789-1", bikePlate: "WR 4410-22", bikeModel: "Royal 150", emergencyName: "Kojo Ofori", emergencyPhone: "020 551 0042", status: "active", createdAt: ago(32), updatedAt: ago(5) },
    { ...base, id: "r3", code: "PR-0003", name: "Ebo Quayson", phone: "055 902 3346", area: "Effia", ghanaCard: "GHA-734567890-2", bikePlate: "WR 1187-23", bikeModel: "Haojue 125", status: "active", createdAt: ago(9), updatedAt: ago(9) },
    { ...base, id: "r4", code: "PR-0004", name: "Fiifi Mensah", phone: "027 114 9087", area: "Kwesimintsim", ghanaCard: null, bikePlate: "WR 3052-20", bikeModel: "Bajaj Boxer", status: "suspended", notes: "Paused until he renews his bike papers", createdAt: ago(25), updatedAt: ago(2) },
  ];
}
