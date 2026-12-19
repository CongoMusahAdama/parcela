import type { NextConfig } from "next";

function resolveApiProxyTarget(): string {
  const configured = process.env.API_PROXY_TARGET?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NODE_ENV !== "production") return "http://127.0.0.1:3002";
  return "";
}

const apiProxyTarget = resolveApiProxyTarget();

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(self)",
  },
  // Browsers only ever use HTTPS for this site (and its subdomains) for 2 years.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Rules that can't break scripts, maps or payments: no plugins, no <base> tricks,
  // forms only post here, and other sites can't frame our pages (clickjacking).
  {
    key: "Content-Security-Policy",
    value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    if (!apiProxyTarget) {
      if (process.env.NODE_ENV === "production") {
        console.warn(
          "[parcela] API_PROXY_TARGET is not set — /api routes will not proxy to your NestJS backend.",
        );
      }
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/operator-sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest-operator.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
