/**
 * Sample data for the rider app design preview. Nothing here is real: names,
 * numbers and orders are made up so every screen can be tried.
 */

export const RIDER_SHARE = 0.9;
export const CASH_LIMIT = 500;
export const MIN_WITHDRAWAL = 10;
export const PARCELA_MOMO = "055 000 0000";

export const RIDER = {
  name: "Kojo Asante",
  firstName: "Kojo",
  code: "PR-0012",
  phone: "024 555 0142",
  momo: "024 555 0142",
  momoNetwork: "MTN MoMo",
  area: "Sekondi-Takoradi",
  rating: 4.8,
  deliveries: 126,
  joined: "March 2026",
  guarantor: { name: "Akosua Asante", relationship: "Sister", phone: "020 555 0199" },
};

export type PaymentType = "prepaid" | "momo" | "cash";

export const PAYMENT_LABEL: Record<PaymentType, string> = {
  prepaid: "Paid already",
  momo: "MoMo on delivery",
  cash: "Cash on delivery",
};

export type Order = {
  ref: string;
  business: string;
  businessPhone: string;
  pickupArea: string;
  pickupAddress: string;
  pickupCode: string;
  customer: string;
  customerPhone: string;
  dropArea: string;
  dropAddress: string;
  item: string;
  size: "Small" | "Medium" | "Heavy";
  km: number;
  minutes: number;
  fee: number;
  payment: PaymentType;
  /** What the customer pays at the door: the goods and the delivery fee. */
  amountDue: number;
  deliveryCode: string;
};

export const NEW_ORDER: Order = {
  ref: "P1234",
  business: "Glow Beauty",
  businessPhone: "024 555 0110",
  pickupArea: "Market Circle",
  pickupAddress: "Shop 14, opposite Melcom",
  pickupCode: "7310",
  customer: "Ama Owusu",
  customerPhone: "020 555 0173",
  dropArea: "Anaji",
  dropAddress: "House 7, near Anaji Total filling station",
  item: "2 jars of shea butter",
  size: "Small",
  km: 4.2,
  minutes: 14,
  fee: 30,
  payment: "cash",
  amountDue: 85,
  deliveryCode: "4821",
};

export const earning = (fee: number) => Math.round(fee * RIDER_SHARE * 100) / 100;

export type TxnKind = "earning" | "cash" | "handin" | "withdrawal" | "bag";

export type Txn = { id: string; kind: TxnKind; title: string; detail: string; amount: number; day: string; time: string };

export const START_TXNS: Txn[] = [
  { id: "t6", kind: "earning", title: "Delivery P1219", detail: "Fee GHS 25 · you keep 90%", amount: 22.5, day: "Today", time: "11:42" },
  { id: "t5", kind: "earning", title: "Delivery P1214", detail: "Fee GHS 20 · you keep 90%", amount: 18, day: "Today", time: "10:05" },
  { id: "t4", kind: "withdrawal", title: "Withdrawal to MoMo", detail: "024 555 0142", amount: -150, day: "Yesterday", time: "19:20" },
  { id: "t3", kind: "handin", title: "Cash handed in", detail: "MoMo to Parcela · ref PR-0012", amount: 120, day: "Yesterday", time: "17:48" },
  { id: "t2", kind: "cash", title: "Cash collected P1198", detail: "Held for Parcela", amount: -120, day: "Yesterday", time: "15:10" },
  { id: "t1", kind: "earning", title: "Delivery P1198", detail: "Fee GHS 40 · you keep 90%", amount: 36, day: "Yesterday", time: "15:10" },
];

/** Balance before the sample transactions above. */
export const OPENING_BALANCE = 119.5;

export type PastOrder = {
  ref: string;
  from: string;
  to: string;
  when: string;
  day: "Today" | "Yesterday";
  time: string;
  earned: number;
  status: "Delivered" | "Failed";
  shop: string;
  shopAddress: string;
  customer: string;
  customerPhone: string;
  dropAddress: string;
  item: string;
  size: "Small" | "Medium" | "Large";
  fee: number;
  payment: PaymentType;
  /** What the customer paid at the door (cash or MoMo), if anything. */
  collected: number;
  km: number;
  minutes: number;
  pickedAt: string;
  reason?: string;
};

export const PAST_ORDERS: PastOrder[] = [
  {
    ref: "P1219", from: "Market Circle", to: "Effia", when: "Today, 11:42", day: "Today", time: "11:42", earned: 22.5, status: "Delivered",
    shop: "Glow Beauty", shopAddress: "Shop 14, opposite Melcom, Market Circle", customer: "Efua Mensah", customerPhone: "024 555 0191",
    dropAddress: "Blue gate behind Effia Hospital, Effia", item: "Body lotion and soap", size: "Small", fee: 25, payment: "cash", collected: 120,
    km: 3.4, minutes: 16, pickedAt: "11:26",
  },
  {
    ref: "P1214", from: "Takoradi Harbour", to: "Beach Road", when: "Today, 10:05", day: "Today", time: "10:05", earned: 18, status: "Delivered",
    shop: "Harbour Phones", shopAddress: "Harbour Road, near the port gate", customer: "Yaw Boateng", customerPhone: "020 555 0144",
    dropAddress: "Beach Road, Hotel Africa junction", item: "Phone charger", size: "Small", fee: 20, payment: "prepaid", collected: 0,
    km: 2.1, minutes: 11, pickedAt: "09:54",
  },
  {
    ref: "P1206", from: "Tanokrom", to: "Kwesimintsim", when: "Yesterday, 18:30", day: "Yesterday", time: "18:30", earned: 0, status: "Failed",
    shop: "Mama's Kitchen", shopAddress: "Tanokrom main road, near the church", customer: "Kofi Arthur", customerPhone: "054 555 0128",
    dropAddress: "Kwesimintsim, behind the school park", item: "Food pack", size: "Medium", fee: 30, payment: "momo", collected: 0,
    km: 4.8, minutes: 0, pickedAt: "18:02", reason: "Customer didn't answer after 3 calls. Parcel returned to the shop.",
  },
  {
    ref: "P1198", from: "Market Circle", to: "Apremdo", when: "Yesterday, 15:10", day: "Yesterday", time: "15:10", earned: 36, status: "Delivered",
    shop: "Adwoa Fabrics", shopAddress: "Market Circle, row C", customer: "Abena Quaye", customerPhone: "024 555 0166",
    dropAddress: "Apremdo, opposite the police station", item: "Wax print fabric, 3 pieces", size: "Medium", fee: 40, payment: "momo", collected: 260,
    km: 7.6, minutes: 24, pickedAt: "14:46",
  },
];

export type DocStatus = "approved" | "review" | "expiring" | "due" | "todo";

export type RiderDoc = { id: string; label: string; detail: string; status: DocStatus; note?: string };

export const DOCS: RiderDoc[] = [
  { id: "ghana-card", label: "Ghana Card", detail: "GHA-7•••••••-3", status: "approved" },
  { id: "licence", label: "Riding licence (Class A)", detail: "Expires 27 Dec 2026", status: "expiring", note: "Expires in 9 days" },
  { id: "bike", label: "Motorbike papers", detail: "GW 4821-23 · insurance to Aug 2027", status: "approved" },
  { id: "roadworthy", label: "Roadworthy certificate", detail: "Expires 3 Jun 2027", status: "approved" },
  { id: "ppe", label: "Helmet and reflective vest", detail: "Photo checked", status: "approved" },
  { id: "police", label: "Police clearance", detail: "Due by 30 Dec 2026", status: "due", note: "Due in 12 days" },
];

/** Sign-up steps, in order. */
export type StepId = "details" | "ghana-card" | "photo" | "licence" | "bike" | "ppe" | "momo" | "guarantor" | "face";

export const SIGNUP_STEPS: { id: StepId; label: string; detail: string }[] = [
  { id: "details", label: "Your details", detail: "Name, date of birth, area, riding experience" },
  { id: "ghana-card", label: "Ghana Card", detail: "Front, back and card number" },
  { id: "licence", label: "Riding licence", detail: "Class A, with expiry date" },
  { id: "bike", label: "Motorbike papers", detail: "Registration, insurance, roadworthy, plate" },
  { id: "ppe", label: "Safety gear", detail: "Photo of your helmet and reflective vest" },
  { id: "momo", label: "MoMo number", detail: "Must be in your own name" },
  { id: "guarantor", label: "Guarantor", detail: "Someone who vouches for you" },
  { id: "face", label: "Face check", detail: "A quick live selfie" },
];

export const money = (n: number) =>
  `${n < 0 ? "−" : ""}GHS ${Math.abs(n).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type NotifKind = "order" | "earning" | "cash" | "document" | "withdrawal" | "approved";
export type Notif = { id: string; kind: NotifKind; title: string; body: string; time: string; day: "Today" | "Earlier"; unread: boolean };

/** What riders get as push notifications, and see again in the app. */
export const NOTIFS: Notif[] = [
  { id: "n1", kind: "order", title: "New order nearby", body: "Market Circle → Anaji · you earn GHS 27.00", time: "Just now", day: "Today", unread: true },
  { id: "n2", kind: "cash", title: "Hand in GHS 85.00 today", body: "Cash from order P1234 is due within 24 hours.", time: "09:30", day: "Today", unread: true },
  { id: "n3", kind: "earning", title: "GHS 22.50 added to your wallet", body: "Delivery P1219 is complete.", time: "11:42", day: "Today", unread: true },
  { id: "n4", kind: "document", title: "Your riding licence expires in 9 days", body: "Upload the new one to keep riding.", time: "Yesterday", day: "Earlier", unread: false },
  { id: "n5", kind: "withdrawal", title: "GHS 150.00 sent to your MoMo", body: "MTN MoMo · 024 555 0142", time: "Yesterday", day: "Earlier", unread: false },
  { id: "n6", kind: "approved", title: "You're approved", body: "Welcome to Parcela. Go online to start earning.", time: "12 Mar", day: "Earlier", unread: false },
];
