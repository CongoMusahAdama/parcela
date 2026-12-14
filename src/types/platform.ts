/** Parcela platform admin — internal onboarding of VIP/STC HQ. */

export type PlatformAccount = {
  id: string;
  /** Email, or the phone number for phone-only logins. */
  email: string;
  phone: string | null;
  displayName: string;
  /** The owner manages team logins. */
  role: "owner" | "admin";
  /** Signed in with a temporary password: must choose their own first. */
  mustChangePassword: boolean;
};

export type PlatformSession = {
  admin: PlatformAccount;
  signedInAt: string;
};
