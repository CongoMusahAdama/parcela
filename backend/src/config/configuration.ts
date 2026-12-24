import { resolveCorsOrigins, resolvePublicWebUrl } from './public-web-url';

export default () => ({
  port: parseInt(process.env.PORT ?? '3002', 10),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/parcela',
  corsOrigins: resolveCorsOrigins(process.env.CORS_ORIGINS),
  mnotify: {
    apiKey: process.env.MNOTIFY_API_KEY ?? '',
    senderId: process.env.MNOTIFY_SENDER_ID ?? 'Parcela',
    enabled: process.env.MNOTIFY_ENABLED === 'true',
    baseUrl: process.env.MNOTIFY_BASE_URL ?? 'https://api.mnotify.com/api',
  },
  seed: {
    onStartup: process.env.SEED_ON_STARTUP !== 'false',
    reset: process.env.SEED_RESET === 'true',
  },
  app: {
    publicWebUrl: resolvePublicWebUrl(process.env.PUBLIC_WEB_URL),
    mobileDeepLinkScheme: process.env.MOBILE_DEEP_LINK_SCHEME ?? 'parcela',
  },
  staff: {
    // Never fall back to a shared default — set STAFF_TOKEN_SECRET in .env.local
    tokenSecret: process.env.STAFF_TOKEN_SECRET ?? '',
    tokenTtlMs: parseInt(process.env.STAFF_TOKEN_TTL_MS ?? String(8 * 60 * 60 * 1000), 10),
  },
  security: {
    // Encrypts and hashes business order keys. Set once and keep it: changing it
    // means every business needs a new key. Falls back to STAFF_TOKEN_SECRET.
    orderKeySecret: process.env.ORDER_KEY_SECRET ?? '',
  },
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY ?? '',
    privateKey: process.env.VAPID_PRIVATE_KEY ?? '',
    subject: process.env.VAPID_SUBJECT ?? 'https://useparcela.com',
  },
  delivery: {
    // Comma-separated team phones that get an SMS for every website booking.
    alertPhones: process.env.DELIVERY_ALERT_PHONES ?? '',
  },
  platform: {
    seedEmail: process.env.PLATFORM_ADMIN_EMAIL ?? 'platform@parcela.app',
    seedPassword: process.env.SEED_PLATFORM_PASSWORD ?? '',
    adminPhone: process.env.PLATFORM_ADMIN_PHONE ?? '',
    /** A dashboard session ends this long after the last check-in (an open dashboard checks in every minute). */
    tokenTtlMs: parseInt(process.env.PLATFORM_TOKEN_TTL_MS ?? String(30 * 60 * 1000), 10),
  },
});
