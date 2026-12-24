import type { PlatformSession } from "@/types/platform";
import {
  fetchPlatformSession,
  platformLoginApi,
  platformLogoutApi,
} from "@/lib/platform-api";
import { ApiError } from "@/lib/api-client";

/** Sign out of the dashboard after this long without a click, key or scroll. */
export const PLATFORM_IDLE_MS = 20 * 60 * 1000;

/** True only when the server says the session has ended (not for a dropped connection). */
export function isSessionEnded(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

/**
 * The signed-in session, or "ended" when the server says it is over, or
 * "offline" when the server couldn't be reached (slow or dropped network).
 */
export async function checkPlatformSession(): Promise<PlatformSession | "ended" | "offline"> {
  try {
    return await fetchPlatformSession();
  } catch (error) {
    return isSessionEnded(error) ? "ended" : "offline";
  }
}


/** Parcela platform admin email (seeded in backend via PLATFORM_ADMIN_EMAIL). */
export const PLATFORM_DEMO_EMAIL =
  process.env.NEXT_PUBLIC_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase() ??
  "amusahcongo@gmail.com";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PHONE_PATTERN = /^\+?[0-9 ]{9,16}$/;

/** Sign in with an email address or a Ghana phone number. */
export function validatePlatformLoginInput(login: string, password: string): string | null {
  const value = login.trim();
  if (!value) return "Enter your email or phone number.";
  if (value.includes("@") ? !EMAIL_PATTERN.test(value) : !PHONE_PATTERN.test(value)) {
    return "Enter a valid email address or phone number, like 024 123 4567.";
  }
  if (!password) return "Enter your password.";
  return null;
}

/** New password rule (same as the server): 8+ characters with letters and numbers. */
export function validateNewPlatformPassword(next: string, confirm: string): string | null {
  if (next.length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
    return "Use at least 8 characters, with letters and numbers.";
  }
  if (next !== confirm) return "The two new passwords don't match.";
  return null;
}

export function getPlatformLoginFailureMessage(error?: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Wrong email, phone number or password.";
}

export async function signInPlatform(login: string, password: string): Promise<PlatformSession> {
  const value = login.trim();
  return platformLoginApi(value.includes("@") ? value.toLowerCase() : value, password);
}

export async function signOutPlatform(): Promise<void> {
  await platformLogoutApi();
}

export function formatPlatformServerDate(at = new Date()): string {
  return at.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function getPlatformTimeGreeting(at = new Date()): string {
  const hour = at.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
