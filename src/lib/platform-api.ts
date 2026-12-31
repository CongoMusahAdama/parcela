import { apiFetch } from "@/lib/api-client";
import type {
  PlatformAuditRow,
  PlatformHqAdminRow,
  PlatformOperatorRow,
  PlatformRenewalReminder,
  PlatformUserRow,
} from "@/lib/platform-demo";
import type { PlatformAccount, PlatformSession } from "@/types/platform";

export type PlatformWorkspaceStats = {
  operatorsTotal: number;
  operatorsConfigured: number;
  operatorsConfigure: number;
  hqAdminsActive: number;
  hqAdminsPending: number;
  usersTotal: number;
  usersActive: number;
  stationsSeeded: number;
};

export type PlatformWorkspace = {
  operators: PlatformOperatorRow[];
  hqAdmins: PlatformHqAdminRow[];
  users: PlatformUserRow[];
  audit: PlatformAuditRow[];
  stats: PlatformWorkspaceStats;
};

export type PlatformCredentialResult = {
  ok: boolean;
  temporaryPassword: string;
  phone: string;
  smsSent: boolean;
};

export type CreateTransportOperatorResult = PlatformOperatorRow & {
  hqSmsSent?: boolean;
  hqTemporaryPassword?: string;
};

export type OperatorReminderResult = PlatformOperatorRow & {
  renewalSmsSent?: boolean;
};

export type OperatorLetterResult = PlatformOperatorRow & {
  letterSmsSent?: boolean;
};

export type DeleteTransportOperatorResult = {
  ok: boolean;
  operatorId: string;
  operatorCode: string;
  operatorName: string;
  removed: {
    staffAccounts: number;
    stations: number;
    parcels: number;
    operatorSettings: number;
  };
};

export type OperatorTerminalInput = {
  name: string;
  city: string;
};

export type OperatorTerminalRow = {
  id: string;
  name: string;
  city: string;
  code: string;
};

export type AddOperatorTerminalsResult = PlatformOperatorRow & {
  created: number;
  skipped: number;
};

export type CreateTransportOperatorPayload = {
  name: string;
  code: string;
  region: string;
  contactEmail?: string;
  contactPhone?: string;
  brandColor?: string;
  logoDataUrl?: string | null;
  cityCount: number;
  stationCount: number;
  terminals?: OperatorTerminalInput[];
  notes?: string;
  agreementDate: string;
  hqName: string;
  hqEmail: string;
  hqPhone?: string;
  issueLoginsNow?: boolean;
  subscriptionPlan: 'annual' | 'trial';
  subscriptionDuration: string;
  subscriptionPaidAt?: string;
  subscriptionAmountGhs?: number;
};

export type UpdateTransportOperatorPayload = {
  name?: string;
  region?: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  brandColor?: string;
  logoDataUrl?: string | null;
  notes?: string;
  agreementDate?: string;
  status?: PlatformOperatorRow['status'];
  hqConfigured?: boolean;
  subscriptionPlan?: 'annual' | 'trial' | null;
  subscriptionPaidAt?: string;
  subscriptionExpiresAt?: string;
  subscriptionAmountGhs?: number;
};

/** Sign in with an email address or a phone number. */
export async function platformLoginApi(login: string, password: string): Promise<PlatformSession> {
  return apiFetch<PlatformSession>("/platform/login", {
    method: "POST",
    body: JSON.stringify({ login, password }),
  });
}

export async function changePlatformPasswordApi(currentPassword: string, newPassword: string): Promise<PlatformSession> {
  return apiFetch<PlatformSession>("/platform/account/password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function updatePlatformAccountApi(patch: {
  displayName?: string;
  phone?: string;
  email?: string;
}): Promise<PlatformSession> {
  return apiFetch<PlatformSession>("/platform/account", { method: "PATCH", body: JSON.stringify(patch) });
}

export type PlatformTeamMember = PlatformAccount & {
  loginEmail: string | null;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
};

export type TeamLoginResult = { member: PlatformTeamMember; tempPassword: string; smsSent: boolean };

export async function listPlatformTeamApi(): Promise<PlatformTeamMember[]> {
  return apiFetch("/platform/team");
}

export async function createPlatformTeamMemberApi(input: {
  displayName: string;
  phone?: string;
  email?: string;
  sendSms?: boolean;
}): Promise<TeamLoginResult> {
  return apiFetch("/platform/team", { method: "POST", body: JSON.stringify(input) });
}

export async function resetPlatformTeamPasswordApi(id: string, sendSms: boolean): Promise<TeamLoginResult> {
  return apiFetch(`/platform/team/${encodeURIComponent(id)}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ sendSms }),
  });
}

export async function setPlatformTeamActiveApi(id: string, active: boolean): Promise<PlatformTeamMember> {
  return apiFetch(`/platform/team/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ active }),
  });
}

export async function platformLogoutApi(): Promise<void> {
  await apiFetch("/platform/logout", { method: "POST" });
}

export async function fetchPlatformSession(): Promise<PlatformSession> {
  return apiFetch<PlatformSession>("/platform/session");
}

export async function revokeAllPlatformSessionsApi(): Promise<{ ok: boolean; revokedAt: string }> {
  return apiFetch<{ ok: boolean; revokedAt: string }>("/platform/sessions/revoke-all", {
    method: "POST",
  });
}

export async function fetchPlatformWorkspace(): Promise<PlatformWorkspace> {
  return apiFetch<PlatformWorkspace>("/platform/workspace");
}

export async function fetchGhanaCitiesApi(): Promise<string[]> {
  return apiFetch<string[]>("/stations/cities/list");
}

export async function createTransportOperatorApi(
  payload: CreateTransportOperatorPayload,
): Promise<CreateTransportOperatorResult> {
  return apiFetch<CreateTransportOperatorResult>("/platform/operators", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateTransportOperatorApi(
  operatorId: string,
  payload: UpdateTransportOperatorPayload,
): Promise<PlatformOperatorRow> {
  return apiFetch<PlatformOperatorRow>(`/platform/operators/${operatorId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function markOperatorConfiguredApi(operatorId: string): Promise<PlatformOperatorRow> {
  return apiFetch<PlatformOperatorRow>(`/platform/operators/${operatorId}/mark-configured`, {
    method: "POST",
  });
}

export async function toggleOperatorSuspendApi(operatorId: string): Promise<PlatformOperatorRow> {
  return apiFetch<PlatformOperatorRow>(`/platform/operators/${operatorId}/toggle-suspend`, {
    method: "POST",
  });
}

export async function fetchOperatorTerminalsApi(
  operatorId: string,
): Promise<OperatorTerminalRow[]> {
  return apiFetch<OperatorTerminalRow[]>(`/platform/operators/${operatorId}/terminals`);
}

export async function addOperatorTerminalsApi(
  operatorId: string,
  terminals: OperatorTerminalInput[],
): Promise<AddOperatorTerminalsResult> {
  return apiFetch<AddOperatorTerminalsResult>(`/platform/operators/${operatorId}/terminals`, {
    method: "POST",
    body: JSON.stringify({ terminals }),
  });
}

export async function deleteTransportOperatorApi(
  operatorId: string,
): Promise<DeleteTransportOperatorResult> {
  return apiFetch<DeleteTransportOperatorResult>(
    `/platform/operators/${operatorId}/remove`,
    {
      method: "POST",
    },
  );
}

export async function sendRenewalReminderApi(
  operatorId: string,
  reminder: PlatformRenewalReminder,
): Promise<OperatorReminderResult> {
  return apiFetch<OperatorReminderResult>(`/platform/operators/${operatorId}/renewal-reminder`, {
    method: "POST",
    body: JSON.stringify({ reminder }),
  });
}

export async function recordConfigurationLetterApi(
  operatorId: string,
  agreementDate?: string,
): Promise<OperatorLetterResult> {
  return apiFetch<OperatorLetterResult>(`/platform/operators/${operatorId}/configuration-letter`, {
    method: "POST",
    body: JSON.stringify({ agreementDate }),
  });
}

export async function updateHqAdminApi(
  accountId: string,
  payload: Partial<Pick<PlatformHqAdminRow, "displayName" | "email" | "phone" | "status">>,
): Promise<PlatformHqAdminRow> {
  return apiFetch<PlatformHqAdminRow>(`/platform/hq-admins/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function issueHqCredentialsApi(accountId: string): Promise<PlatformCredentialResult> {
  return apiFetch<PlatformCredentialResult>(`/platform/hq-admins/${accountId}/issue-credentials`, {
    method: "POST",
  });
}

export async function resetHqPasswordApi(accountId: string): Promise<PlatformCredentialResult> {
  return apiFetch<PlatformCredentialResult>(`/platform/hq-admins/${accountId}/reset-password`, {
    method: "POST",
  });
}

export type DeleteHqAdminResult = {
  ok: boolean;
  id: string;
  email: string;
  operatorCode: string;
};

export async function deleteHqAdminApi(accountId: string): Promise<DeleteHqAdminResult> {
  return apiFetch<DeleteHqAdminResult>(`/platform/hq-admins/${accountId}/remove`, {
    method: "POST",
  });
}

export async function updatePlatformUserApi(
  accountId: string,
  payload: Partial<Pick<PlatformUserRow, "displayName" | "email" | "phone" | "status">>,
): Promise<PlatformUserRow> {
  return apiFetch<PlatformUserRow>(`/platform/users/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function resetPlatformUserLoginApi(accountId: string): Promise<PlatformCredentialResult> {
  return apiFetch<PlatformCredentialResult>(`/platform/users/${accountId}/reset-login`, {
    method: "POST",
  });
}

export type PlatformNotificationAudience = "hq" | "lead" | "staff" | "general";

export type PlatformNotificationRow = {
  id: string;
  title: string;
  body: string;
  audience: PlatformNotificationAudience;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  actorEmail: string | null;
  sentAt: string;
};

export async function listPlatformNotificationsApi(): Promise<PlatformNotificationRow[]> {
  return apiFetch<PlatformNotificationRow[]>("/platform/notifications");
}

export async function sendPlatformNotificationApi(payload: {
  title: string;
  body: string;
  audience: PlatformNotificationAudience;
}): Promise<PlatformNotificationRow> {
  return apiFetch<PlatformNotificationRow>("/platform/notifications", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type DeliveryStatus = "new" | "confirmed" | "picked_up" | "delivered" | "cancelled";

export type PaymentStatus = "unpaid" | "paid";
export type PaymentMethod = "momo" | "cash" | "bank" | "card";

export type DeliveryOrderRow = {
  id: string;
  /** Tracking code the customer uses, e.g. PD-7K3QX2. */
  reference: string;
  /** 4-digit code the rider gives the business at pickup. */
  pickupCode: string | null;
  trackUrl: string;
  status: DeliveryStatus;
  timeline: { status: DeliveryStatus; at: string }[];
  riderName: string | null;
  riderPhone: string | null;
  riderAssignedAt: string | null;
  /** Final price (GH₵). Paid to Parcela, never to the rider. */
  price: number | null;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  payLink?: string | null;
  cashWithRider?: boolean;
  paidAt: string | null;
  commissionPercent: number | null;
  parcelaShare: number | null;
  riderShare: number | null;
  riderPaidAt: string | null;
  /** The team checked with the customer that it arrived; the rider is paid only after this. */
  deliveryConfirmedAt?: string | null;
  deliveryConfirmedBy?: string | null;
  city: string;
  businessName: string;
  businessPhone: string;
  pickupArea: string;
  pickupAddress: string;
  customerName: string;
  customerPhone: string;
  dropoffArea: string;
  dropoffAddress: string;
  item: string;
  size: "small" | "medium" | "large";
  notes: string | null;
  estimateLow: number | null;
  estimateHigh: number | null;
  /** How the customer chose to pay on /book: "online" or "on-delivery" (null: not asked). */
  payChoice?: "online" | "on-delivery" | null;
  /** The customer paid the business for goods + delivery; the business sends Parcela the fee. */
  businessCollects?: boolean;
  /** Riders get it only after the business marks it packed. */
  waitForPacking?: boolean;
  packedAt?: string | null;
  /** Placed on the business's website, not sent to Parcela yet. */
  withBusiness?: boolean;
  /** What riders wait for: the business packing, or the parcel arriving at Parcela's pickup point. */
  holdFor?: "packed" | "at-pickup" | null;
  /** When the team ticked "Arrived at the pickup point". */
  arrivedAt?: string | null;
  /** The business's own place, when the pickup moved to Parcela's pickup point. */
  businessPickupArea?: string | null;
  /** One payment business: Parcela collects the goods money too. */
  collectGoods?: boolean;
  goodsAmount?: number | null;
  /** Delivery fee + goods (when collected): what the customer pays Parcela. */
  amountDue?: number;
  goodsPayout?: "pending" | "paid" | null;
  goodsPaidAt?: string | null;
  goodsPaidBy?: "split" | "transfer" | "hand" | null;
  /** "book" (the /book page) or "website" (sent by a business's own site). */
  source: string;
  businessId: string | null;
  /** The business's own order number, when their website sent one. */
  externalRef: string | null;
  alertsSent: number;
  updatedBy: string | null;
  /** The customer's rating from the link in the delivered SMS. */
  rating?: { stars: number; comment: string | null; problem: string | null; at: string } | null;
  createdAt: string;
  updatedAt: string;
};

export async function listDeliveryOrdersApi(): Promise<DeliveryOrderRow[]> {
  return apiFetch<DeliveryOrderRow[]>("/platform/deliveries");
}

/** Orders on businesses' websites that the business hasn't packed and sent to Parcela yet. */
export async function listOrdersWithBusinessApi(): Promise<DeliveryOrderRow[]> {
  return apiFetch<DeliveryOrderRow[]>("/platform/deliveries/with-business");
}

export async function updateDeliveryStatusApi(
  id: string,
  status: DeliveryStatus,
): Promise<DeliveryOrderRow> {
  return apiFetch<DeliveryOrderRow>(`/platform/deliveries/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function assignDeliveryRiderApi(
  id: string,
  rider: { riderName: string; riderPhone: string },
): Promise<DeliveryOrderRow & { riderSmsSent: boolean }> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/rider`, {
    method: "PATCH",
    body: JSON.stringify(rider),
  });
}

export type DeliveryPushConfig = { enabled: boolean; publicKey: string; newCount: number };

export async function fetchDeliveryPushConfigApi(): Promise<DeliveryPushConfig> {
  return apiFetch<DeliveryPushConfig>("/platform/deliveries/push/config");
}

export async function subscribeDeliveryPushApi(payload: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}): Promise<{ ok: boolean; devices: number }> {
  return apiFetch("/platform/deliveries/push/subscribe", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function unsubscribeDeliveryPushApi(endpoint: string): Promise<{ ok: boolean }> {
  return apiFetch("/platform/deliveries/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint }),
  });
}

export async function sendTestDeliveryPushApi(): Promise<{ sent: number }> {
  return apiFetch("/platform/deliveries/push/test", { method: "POST" });
}

/** The customer said the parcel arrived: release the rider's money. */
export async function confirmDeliveryApi(
  id: string,
): Promise<DeliveryOrderRow & { payout: "waiting-payment" | "owes-cash" | "wallet" | "sent" }> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/confirm-delivery`, { method: "POST" });
}

/** "on-delivery": Parcela agreed that the rider collects the money for this order. */
export async function setDeliveryPayChoiceApi(id: string, payChoice: "online" | "on-delivery"): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/pay-choice`, {
    method: "PATCH",
    body: JSON.stringify({ payChoice }),
  });
}

export async function setDeliveryPriceApi(id: string, price: number): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/price`, {
    method: "PATCH",
    body: JSON.stringify({ price }),
  });
}

export async function recordDeliveryPaymentApi(
  id: string,
  payload: { paid: boolean; price?: number; method?: PaymentMethod },
): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/payment`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function recordRiderPayoutApi(orderIds: string[], paid: boolean): Promise<{ updated: number }> {
  return apiFetch("/platform/deliveries/payouts", {
    method: "POST",
    body: JSON.stringify({ orderIds, paid }),
  });
}

export type DeliverySettings = { commissionPercent: number };

export async function fetchDeliverySettingsApi(): Promise<DeliverySettings> {
  return apiFetch("/platform/deliveries/settings");
}

export async function updateDeliverySettingsApi(commissionPercent: number): Promise<DeliverySettings> {
  return apiFetch("/platform/deliveries/settings", {
    method: "PATCH",
    body: JSON.stringify({ commissionPercent }),
  });
}

export type SetupType = "your-website" | "shopify-woocommerce" | "instagram" | "whatsapp" | "sms-alerts";
export type BusinessStatus = "lead" | "setting_up" | "live" | "paused";

/** A place riders collect from: an area or city (picked or typed) and the address there. */
export type PickupPoint = { area: string; address?: string };

export type DeliveryBusinessRow = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string;
  email: string | null;
  area: string;
  address: string | null;
  /** All pickup places; the first is the main one (same as area + address). */
  pickupPoints?: PickupPoint[];
  setupType: SetupType;
  status: BusinessStatus;
  checklist: string[];
  storeLink: string | null;
  notes: string | null;
  liveAt: string | null;
  /** They have a secret order key (stored hashed; shown only after a password check). */
  hasOrderKey: boolean;
  /** Last 4 characters of the key, to tell keys apart. */
  orderKeyHint: string | null;
  orderKeyCreatedAt: string | null;
  /** Their public booking page: /shop/<slug>. */
  bookingSlug: string | null;
  /** Last order that came in from their website, store, link or the team. */
  lastOrderAt: string | null;
  /** How customers pay: delivery fee only, or one payment (goods + delivery) through Parcela. */
  paymentMode?: PaymentMode;
  /** When riders are alerted about its orders. */
  riderCall?: RiderCall;
  payoutMethod?: "momo" | "bank" | null;
  /** MoMo network (MTN, Telecel, AT) or the bank's Paystack code. */
  payoutNetwork?: string | null;
  payoutBankName?: string | null;
  payoutNumber?: string | null;
  payoutName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentMode = "fee-only" | "one-payment" | "business-collects";

/** When riders are alerted: at Parcela's pickup point (team ticks Arrived), when packed, or straight away. */
export type RiderCall = "at-pickup" | "packed" | "now";

/** Parcela's pickup point in Accra, where businesses bring packed parcels. */
export type PickupHub = { city?: string; area: string; address: string; phone: string };

export function fetchPickupHubApi(city = "Accra"): Promise<PickupHub> {
  return apiFetch(`/platform/deliveries/pickup-hub?city=${encodeURIComponent(city)}`);
}

export function savePickupHubApi(hub: PickupHub): Promise<PickupHub> {
  return apiFetch("/platform/deliveries/pickup-hub", { method: "PUT", body: JSON.stringify(hub) });
}

/** The team ticks "Arrived at the pickup point": riders are alerted now. */
export async function markDeliveryArrivedApi(id: string, riderId?: string): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/arrived`, {
    method: "POST",
    body: JSON.stringify(riderId ? { riderId } : {}),
  });
}

/** What Parcela owes a "one payment" business for goods it collected. */
export type BusinessPayoutSummary = {
  businessId: string;
  name: string;
  paymentMode: PaymentMode;
  payoutReady: boolean;
  owed: number;
  owedOrders: number;
  pending: number;
  waiting: number;
  paidTotal: number;
  lastPaidAt: string | null;
};

export type BusinessPayoutOrder = {
  id: string;
  reference: string;
  customerName: string;
  goodsAmount: number;
  status: DeliveryStatus;
  paymentStatus: string;
  payout: "owed" | "pending" | "paid" | "not-yet";
  paidAt: string | null;
  createdAt: string;
};

export function businessPayoutsApi(): Promise<BusinessPayoutSummary[]> {
  return apiFetch("/platform/businesses/payouts");
}

export function businessPayoutOrdersApi(id: string): Promise<BusinessPayoutOrder[]> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}/payouts`);
}

export function payBusinessApi(id: string): Promise<{ sent: boolean; amount: number; message: string }> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}/payouts/pay`, { method: "POST" });
}

export function markBusinessPaidApi(id: string): Promise<{ amount: number; orders: number }> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}/payouts/manual`, { method: "POST" });
}

export function ghanaBanksApi(): Promise<{ name: string; code: string }[]> {
  return apiFetch("/platform/businesses/banks");
}

export function setOrderGoodsApi(id: string, goodsAmount: number): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/goods`, { method: "PATCH", body: JSON.stringify({ goodsAmount }) });
}

export type BusinessInput = {
  name: string;
  contactName?: string;
  phone: string;
  email?: string;
  area: string;
  address?: string;
  pickupPoints?: PickupPoint[];
  setupType: SetupType;
  storeLink?: string;
  notes?: string;
  paymentMode?: PaymentMode;
  riderCall?: RiderCall;
  payoutMethod?: "momo" | "bank";
  payoutNetwork?: string;
  payoutBankName?: string;
  payoutNumber?: string;
  payoutName?: string;
};

export async function listBusinessesApi(): Promise<DeliveryBusinessRow[]> {
  return apiFetch("/platform/businesses");
}

export async function createBusinessApi(input: BusinessInput): Promise<DeliveryBusinessRow> {
  return apiFetch("/platform/businesses", { method: "POST", body: JSON.stringify(input) });
}

export type WebsiteCheckResult = {
  result: "active" | "warning" | "down";
  message: string;
  url: string;
  title: string | null;
  platform: string | null;
};

/** Opens a website from our server to see whether it is online and working. */
export async function checkWebsiteApi(url: string): Promise<WebsiteCheckResult> {
  return apiFetch("/platform/businesses/check-website", { method: "POST", body: JSON.stringify({ url }) });
}

export async function updateBusinessApi(
  id: string,
  patch: Partial<BusinessInput> & { status?: BusinessStatus; checklist?: string[] },
): Promise<DeliveryBusinessRow> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

// ── Riders ──────────────────────────────────────────────────────────────────

export type RiderStatus = "applicant" | "pending" | "active" | "paused" | "suspended" | "rejected";

export type RiderDecision = "approve" | "reject" | "pause" | "suspend" | "reactivate";

export type DeliveryRiderRow = {
  id: string;
  /** Printed on the ID card, e.g. PR-0007. */
  code: string;
  name: string;
  phone: string;
  area: string;
  ghanaCard: string | null;
  bikePlate: string | null;
  bikeModel: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  /** Small JPEG data URL. */
  photo: string | null;
  status: RiderStatus;
  notes: string | null;
  /** "signup": joined in the rider app. "admin": added on this page. */
  source?: "signup" | "admin";
  hasLogin?: boolean;
  experience?: string | null;
  bikeOwnership?: string | null;
  dateOfBirth?: string | null;
  licenceNumber?: string | null;
  licenceExpiry?: string | null;
  insuranceExpiry?: string | null;
  roadworthyExpiry?: string | null;
  momoNetwork?: string | null;
  momoNumber?: string | null;
  pendingMomoNetwork?: string | null;
  pendingMomoNumber?: string | null;
  momoChangeRequestedAt?: string | null;
  pendingPhoto?: string | null;
  photoChangeRequestedAt?: string | null;
  passwordResetRequestedAt?: string | null;
  guarantorName?: string | null;
  guarantorPhone?: string | null;
  guarantorRelation?: string | null;
  /** Application steps finished, e.g. "ghana-card". */
  steps?: string[];
  /** Kinds of document photos uploaded. */
  documents?: string[];
  submittedAt?: string | null;
  /** Rider terms version the rider accepted, and when. */
  termsVersion?: string | null;
  termsAcceptedAt?: string | null;
  /** The rider pressed Go online in the app. */
  online?: boolean;
  onlineAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  reviewNote?: string | null;
  policeDueAt?: string | null;
  bikePhotosAskedAt?: string | null;
  bikePhotosDueAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RiderDocument = { kind: string; image: string; updatedAt: string | null };

export async function riderDocumentsApi(id: string): Promise<RiderDocument[]> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/documents`);
}

export async function deleteRiderApi(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function reviewRiderApi(
  id: string,
  decision: RiderDecision,
  note?: string,
): Promise<DeliveryRiderRow & { smsSent: boolean }> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/review`, {
    method: "POST",
    body: JSON.stringify(note ? { decision, note } : { decision }),
  });
}

/** SMS and app notification to riders who have not added their motorbike photos. */
export async function askBikePhotosApi(): Promise<{ reached: string[]; notReached: string[] }> {
  return apiFetch("/platform/riders/bike-photos/ask", { method: "POST" });
}

/** Save a document photo the team collected in person. Returns the rider with steps worked out again. */
export async function saveRiderDocumentApi(id: string, kind: string, image: string): Promise<DeliveryRiderRow> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/documents`, {
    method: "PUT",
    body: JSON.stringify({ kind, image }),
  });
}

/** Approve or decline a rider's request to be paid on a new MoMo number. */
export async function decideRiderPhotoApi(id: string, decision: "approve" | "decline", requestedAt: string): Promise<DeliveryRiderRow> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/photo`, {
    method: "POST",
    body: JSON.stringify({ decision, requestedAt }),
  });
}

export async function decideRiderMomoApi(id: string, decision: "approve" | "decline"): Promise<DeliveryRiderRow> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/momo`, {
    method: "POST",
    body: JSON.stringify({ decision }),
  });
}

export async function sendRiderLoginApi(id: string): Promise<{ smsSent: boolean; tempPassword?: string }> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/send-login`, { method: "POST" });
}

export type RiderInput = {
  name: string;
  phone: string;
  area: string;
  ghanaCard?: string;
  bikePlate?: string;
  bikeModel?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  photo?: string;
  notes?: string;
  experience?: string;
  bikeOwnership?: string;
  dateOfBirth?: string;
  licenceNumber?: string;
  licenceExpiry?: string;
  insuranceExpiry?: string;
  roadworthyExpiry?: string;
  momoNetwork?: string;
  momoNumber?: string;
  guarantorName?: string;
  guarantorPhone?: string;
  guarantorRelation?: string;
};

export async function listRidersApi(): Promise<DeliveryRiderRow[]> {
  return apiFetch("/platform/riders");
}

export async function createRiderApi(input: RiderInput): Promise<DeliveryRiderRow> {
  return apiFetch("/platform/riders", { method: "POST", body: JSON.stringify(input) });
}

export async function updateRiderApi(
  id: string,
  patch: Partial<RiderInput> & { status?: RiderStatus },
): Promise<DeliveryRiderRow> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/** Show a business's order key: needs the signed-in admin's password. */
export async function revealBusinessKeyApi(id: string, password: string): Promise<{ orderKey: string }> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}/order-key/reveal`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

/** New order key (password needed); the old one stops working at once. */
export async function rotateBusinessKeyApi(
  id: string,
  password: string,
): Promise<{ business: DeliveryBusinessRow; orderKey: string }> {
  return apiFetch(`/platform/businesses/${encodeURIComponent(id)}/order-key`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

/** A real test order through the website path. The key never leaves the server. */
export async function sendBusinessTestOrderApi(id: string) {
  return apiFetch<{ reference: string; trackUrl: string; status: string }>(
    `/platform/businesses/${encodeURIComponent(id)}/test-order`,
    { method: "POST" },
  );
}

export type TeamOrderChannel = "whatsapp" | "sms" | "phone" | "walk-in";

export type TeamOrderInput = {
  /** Position of the chosen pickup place when a listed business has several. */
  pickupPoint?: number;
  businessId?: string;
  businessName: string;
  businessPhone: string;
  pickupArea: string;
  pickupAddress: string;
  customerName: string;
  customerPhone: string;
  dropoffArea: string;
  dropoffAddress: string;
  item: string;
  size: "small" | "medium" | "large";
  notes?: string;
  orderNumber?: string;
  channel: TeamOrderChannel;
};

/** The team types in an order from WhatsApp, an SMS alert or a call. */
export async function createTeamOrderApi(input: TeamOrderInput) {
  return apiFetch<{ id: string; reference: string; pickupCode: string; trackUrl: string; status: string }>(
    "/platform/deliveries",
    { method: "POST", body: JSON.stringify(input) },
  );
}

/* ------------------------------ rider wallets ------------------------------ */

export type RiderWalletEntryRow = {
  id: string;
  type: "earning" | "cash_held" | "cash_handin" | "withdrawal" | "adjustment";
  amount: number;
  status: "done" | "pending" | "failed";
  reference: string | null;
  note: string | null;
  by: string | null;
  at: string;
};

export type RiderWalletView = {
  balance: number;
  cashOwed: number;
  overCashLimit: boolean;
  earnedThisWeek: number;
  pendingWithdrawals: number;
  payoutsAutomatic: boolean;
  entries: RiderWalletEntryRow[];
};

export function fetchDeliveryPricingApi(): Promise<import("@/lib/delivery-pricing").DeliveryPricing> {
  return apiFetch("/platform/deliveries/pricing");
}

export function saveDeliveryPricingApi(
  pricing: import("@/lib/delivery-pricing").DeliveryPricing,
): Promise<import("@/lib/delivery-pricing").DeliveryPricing> {
  return apiFetch("/platform/deliveries/pricing", { method: "PUT", body: JSON.stringify({ pricing }) });
}

/** Busy hours (Ghana time): prices go up by extra [low, high]. */
export type BusyHours = { on: boolean; weekdaysOnly: boolean; windows: { from: string; to: string }[]; extra: [number, number] };

/** Accra zone prices (admin only): the zones, the draft and the published prices. */
export type AccraZonesState = {
  pickup: string;
  zones: { id: string; city?: string; name: string; group: string; places: string[]; note?: string }[];
  /** Each city's pickup point, e.g. { Accra: "Kaneshie", "Sekondi-Takoradi": "Anaji" }. */
  pickups?: Record<string, string>;
  /** Rough [lat, lng] of each place, for distances. */
  coords: Record<string, [number, number]>;
  /** Price range [low, high] by place. */
  draft: Record<string, [number, number]>;
  live: Record<string, [number, number]>;
  busyDraft: BusyHours;
  busyLive: BusyHours;
  publishedAt?: string;
  publishedBy?: string;
  draftAt?: string;
  draftBy?: string;
  changed: boolean;
};

export function fetchAccraZonesApi(): Promise<AccraZonesState> {
  return apiFetch("/platform/deliveries/accra-zones");
}

/** Saves the draft; with publish, orders start using it. */
export function saveAccraZonesApi(
  prices: Record<string, [number, number]>,
  busy: BusyHours,
  publish: boolean,
): Promise<AccraZonesState> {
  return apiFetch("/platform/deliveries/accra-zones", { method: "PUT", body: JSON.stringify({ prices, busy, publish }) });
}

export type RiderWalletOverview = {
  riderId: string;
  code: string;
  name: string;
  balance: number;
  cashOwed: number;
  deliveries: number;
  earnedTotal: number;
  paidOutTotal: number;
  cashCollected: number;
  handedIn: number;
  pendingWithdrawals: number;
};

export async function riderWalletsApi(): Promise<{ paystack: string; riders: RiderWalletOverview[] }> {
  return apiFetch("/platform/riders/wallets");
}

export async function riderPaidByHandApi(id: string, amount: number): Promise<unknown> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/wallet/paid-out`, {
    method: "POST",
    body: JSON.stringify({ amount, requestId: crypto.randomUUID() }),
  });
}

export async function riderWalletApi(id: string): Promise<RiderWalletView> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/wallet`);
}

export async function recordOfficeHandInApi(id: string, amount: number, note?: string): Promise<RiderWalletView> {
  return apiFetch(`/platform/riders/${encodeURIComponent(id)}/wallet/hand-in`, {
    method: "POST",
    body: JSON.stringify(note ? { amount, note } : { amount }),
  });
}

export async function settleWithdrawalApi(entryId: string, result: "done" | "failed"): Promise<RiderWalletView> {
  return apiFetch(`/platform/riders/wallet/withdrawals/${encodeURIComponent(entryId)}`, {
    method: "POST",
    body: JSON.stringify({ result }),
  });
}

/** "Packed, call rider": riders are alerted now. */
export async function markDeliveryPackedApi(id: string): Promise<DeliveryOrderRow> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/packed`, { method: "POST" });
}

/** Deletes an order for good (test orders). Paystack-paid orders are refused. */
export async function deleteDeliveryOrderApi(id: string): Promise<{ ok: true; reference: string; walletRemoved: number }> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function sendDeliveryPayLinkApi(id: string): Promise<DeliveryOrderRow & { smsSent: boolean }> {
  return apiFetch(`/platform/deliveries/${encodeURIComponent(id)}/pay-link`, { method: "POST" });
}

export type SmsLogRow = {
  id: string;
  to: string;
  message: string;
  status: "sent" | "failed" | "off";
  error: string | null;
  reference: string | null;
  at: string | null;
};

export type SmsLogView = { enabled: boolean; credits: number | null; messages: SmsLogRow[] };

/** Every SMS Parcela sent (codes and passwords hidden) and the credits left. */
export async function smsLogApi(): Promise<SmsLogView> {
  return apiFetch("/platform/deliveries/sms-log");
}
