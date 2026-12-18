import type { NextRequest } from "next/server";

/**
 * The rider app's install details. On rider.useparcela.com the app lives at "/",
 * on the main site under /ride. ?start=live opens the real app instead of the preview.
 */
export function GET(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const onRiderHost = host.startsWith("rider.");
  const base = onRiderHost ? "" : "/ride";
  const live = req.nextUrl.searchParams.get("start") === "live";
  const manifest = {
    id: onRiderHost ? "/" : "/ride",
    name: "Parcela Rider",
    short_name: "Parcela Rider",
    description: "Deliver for Parcela: get orders, directions and your earnings.",
    start_url: `${base}${live ? "/live" : ""}${base || live ? "" : "/"}?source=pwa`,
    scope: onRiderHost ? "/" : "/ride",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0e100f",
    orientation: "portrait",
    categories: ["business", "navigation"],
    icons: [
      { src: "/icons/icon-192.png?v=white", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png?v=white", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png?v=white", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png?v=white", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
