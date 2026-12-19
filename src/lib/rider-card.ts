import QRCode from "qrcode";
import { apiFetch } from "@/lib/api-client";

/** Public page a business opens by scanning the QR code on a rider's card. */
export const RIDER_VERIFY_PATH = "/r";
export const PUBLIC_SITE = "https://www.useparcela.com";
/** Parcela's own line (the website WhatsApp number), printed on the card. */
export { WHATSAPP_DISPLAY as PARCELA_SUPPORT_PHONE } from "@/lib/landing-contact";

export type PublicRiderCheck = {
  code: string;
  /** Null when the rider is not active: only active riders are shown. */
  name: string | null;
  area: string | null;
  photo: string | null;
  bikePlate: string | null;
  active: boolean;
  since: string | null;
};

/** "pr7", "PR-0007", "pr 0007" → PR-0007; anything else → null. */
export function normalizeRiderCode(raw: string): string | null {
  const digits = raw.trim().toUpperCase().replace(/^PR[\s-]*/, "");
  if (!/^\d{1,6}$/.test(digits)) return null;
  return `PR-${digits.padStart(4, "0")}`;
}

export function riderVerifyUrl(code: string, origin = PUBLIC_SITE) {
  return `${origin}${RIDER_VERIFY_PATH}/${code}`;
}

export function fetchRiderCheck(code: string) {
  return apiFetch<PublicRiderCheck>(`/riders/verify/${encodeURIComponent(code)}`);
}

/** QR code as an SVG data URL (sharp when printed at any size). */
export async function riderQrDataUrl(code: string, origin?: string) {
  const svg = await QRCode.toString(riderVerifyUrl(code, origin), {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0f2a3d", light: "#ffffff" },
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Shrinks a chosen photo to a small square JPEG for the card (about 20–40 KB). */
export function resizePhoto(file: File, size = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Choose a photo (JPG or PNG)."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      // Centre crop to a square, a little higher than centre to keep the face.
      const sx = (img.width - side) / 2;
      const sy = Math.max(0, (img.height - side) / 2 - side * 0.08);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo could not be read."));
    };
    img.src = url;
  });
}
