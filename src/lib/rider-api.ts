import { apiFetch } from "@/lib/api-client";

/** Rider app API: sign-up, application, and the rider's own orders. */

const TOKEN_KEY = "parcela-rider-token";

export const riderToken = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => window.localStorage.setItem(TOKEN_KEY, t),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

function authed<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = riderToken.get();
  return apiFetch<T>(path, {
    ...init,
    headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export type RiderAccountStatus = "applicant" | "pending" | "active" | "paused" | "suspended" | "rejected";

export type RiderMe = {
  id: string;
  code: string;
  name: string;
  firstName: string;
  phone: string;
  area: string;
  status: RiderAccountStatus;
  source: string;
  hasPassword: boolean;
  mustChangePassword: boolean;
  steps: string[];
  documents: string[];
  photo: string | null;
  experience: string | null;
  bikeOwnership: string | null;
  dateOfBirth: string | null;
  ghanaCard: string | null;
  licenceNumber: string | null;
  licenceExpiry: string | null;
  bikePlate: string | null;
  bikeModel: string | null;
  insuranceExpiry: string | null;
  roadworthyExpiry: string | null;
  momoNetwork: string | null;
  momoNumber: string | null;
  pendingMomoNetwork?: string | null;
  pendingMomoNumber?: string | null;
  /** A new picture waiting for the team. */
  pendingPhoto?: string | null;
  guarantorName: string | null;
  guarantorPhone: string | null;
  guarantorRelation: string | null;
  submittedAt: string | null;
  /** True when the rider accepted the current version of the rider terms. */
  termsAccepted: boolean;
  termsVersion: string;
  /** When they accepted the terms. */
  termsAcceptedAt?: string | null;
  reviewNote: string | null;
  policeDueAt: string | null;
  /** The day the motorbike photos must be in by, when we asked for them. */
  bikePhotosDueAt?: string | null;
  /** Switched on with Go online on the home screen. */
  online?: boolean;
  /** Stars from customers. */
  rating?: { average: number | null; count: number };
  createdAt: string;
};

export type RiderSignup = {
  firstName: string;
  lastName: string;
  phone: string;
  area: string;
  experience: string;
  bikeOwnership: string;
};

export type CodeSent = { sent: boolean; devCode?: string };
export type Session = { token: string; rider: RiderMe };

export type RiderJob = {
  id: string;
  reference: string;
  status: "new" | "confirmed" | "picked_up" | "delivered" | "cancelled";
  businessName: string;
  businessPhone: string;
  pickupArea: string;
  pickupAddress: string;
  pickupCode: string | null;
  customerName: string;
  customerPhone: string;
  dropoffArea: string;
  dropoffAddress: string;
  item: string;
  size: string;
  notes: string | null;
  price: number | null;
  /** Goods money collected for a "one payment" business (0 or missing when none). */
  goodsAmount?: number | null;
  /** What the customer pays in total: goods + delivery. */
  amountDue?: number | null;
  paymentStatus: string;
  /** "on-delivery": Parcela agreed that the rider collects the money. */
  payChoice?: "online" | "on-delivery" | null;
  paymentMethod?: string | null;
  payLink?: string | null;
  /** The customer already paid the business for everything: collect nothing. */
  businessCollects?: boolean;
  riderShare: number | null;
  /** Parcela checked with the customer that it arrived. */
  confirmed?: boolean;
  riderAssignedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** A new delivery an online rider can accept or decline. */
export type RiderOffer = {
  id: string;
  reference: string;
  businessName: string;
  pickupArea: string;
  pickupAddress: string;
  dropoffArea: string;
  dropoffAddress: string;
  item: string;
  size: string;
  notes: string | null;
  payChoice: "online" | "on-delivery" | null;
  businessCollects?: boolean;
  earning: number | null;
  priceConfirmed: boolean;
  createdAt: string;
};

export type WalletEntry = {
  id: string;
  type: "earning" | "cash_held" | "cash_handin" | "withdrawal" | "adjustment";
  amount: number;
  status: "done" | "pending" | "failed";
  reference: string | null;
  note: string | null;
  at: string;
};

export type RiderWallet = {
  balance: number;
  cashOwed: number;
  overCashLimit: boolean;
  earnedThisWeek: number;
  pendingWithdrawals: number;
  canWithdraw: boolean;
  minWithdrawal: number;
  cashLimit: number;
  payoutsAutomatic: boolean;
  entries: WalletEntry[];
};

export const riderApi = {
  register: (v: RiderSignup) => apiFetch<CodeSent>("/rider-app/register", post(v)),
  requestCode: (phone: string) => apiFetch<CodeSent>("/rider-app/code", post({ phone })),
  verify: (phone: string, code: string) => apiFetch<Session>("/rider-app/verify", post({ phone, code })),
  login: (phone: string, password: string) => apiFetch<Session>("/rider-app/login", post({ phone, password })),
  askReset: (phone: string) => apiFetch<{ ok: boolean }>("/rider-app/forgot", post({ phone })),
  me: () => authed<RiderMe>("/rider-app/me"),
  setPassword: (password: string) => authed<RiderMe>("/rider-app/me/password", post({ password })),
  logout: () => authed<{ ok: boolean }>("/rider-app/me/logout", { method: "POST" }),
  uploadDocument: (kind: string, image: string) =>
    authed<{ kind: string; saved: boolean }>("/rider-app/me/documents", { method: "PUT", body: JSON.stringify({ kind, image }) }),
  saveStep: (step: string, fields: Record<string, string> = {}) =>
    authed<RiderMe>("/rider-app/me/steps", { method: "PATCH", body: JSON.stringify({ step, fields }) }),
  submit: () => authed<RiderMe>("/rider-app/me/submit", { method: "POST" }),
  acceptTerms: (version: string) => authed<RiderMe>("/rider-app/me/terms", post({ version })),
  jobs: () => authed<RiderJob[]>("/rider-app/me/orders"),
  wallet: () => authed<RiderWallet>("/rider-app/me/wallet"),
  offers: () => authed<RiderOffer[]>("/rider-app/me/offers"),
  acceptOffer: (id: string) => authed<RiderJob[]>(`/rider-app/me/offers/${encodeURIComponent(id)}/accept`, post({})),
  declineOffer: (id: string) => authed<{ ok: boolean }>(`/rider-app/me/offers/${encodeURIComponent(id)}/decline`, post({})),
  setOnline: (online: boolean) => authed<RiderMe>("/rider-app/me/online", post({ online })),
  withdraw: (amount: number) => authed<RiderWallet>("/rider-app/me/wallet/withdraw", post({ amount })),
  handIn: (amount?: number) => authed<{ url: string; amount: number }>("/rider-app/me/wallet/hand-in", post(amount ? { amount } : {})),
  collectCash: (orderId: string) => authed<{ ok: boolean; amount: number }>(`/rider-app/me/orders/${encodeURIComponent(orderId)}/cash`, post({})),
  sendPayLink: (orderId: string) => authed<{ sent: boolean; link: string | null }>(`/rider-app/me/orders/${encodeURIComponent(orderId)}/pay-link`, post({})),
  requestMomoChange: (network: string, number: string) => authed<RiderMe>("/rider-app/me/momo", post({ network, number })),
  requestPhotoChange: (image: string) => authed<RiderMe>("/rider-app/me/photo", post({ image })),
  moveJob: (id: string, status: "picked_up" | "delivered") =>
    authed<RiderJob>(`/rider-app/me/orders/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
};

/** Shrinks a document photo so it uploads quickly on mobile data (long side 1280 px). */
export function shrinkDocument(file: File, maxSide = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Choose a photo."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      let quality = 0.78;
      let data = canvas.toDataURL("image/jpeg", quality);
      while (data.length > 850_000 && quality > 0.35) {
        quality -= 0.12;
        data = canvas.toDataURL("image/jpeg", quality);
      }
      resolve(data);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo could not be read. Try again."));
    };
    img.src = url;
  });
}
