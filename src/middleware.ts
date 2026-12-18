import { NextResponse, type NextRequest } from "next/server";

/**
 * rider.useparcela.com is the rider app: its pages live under /ride, so
 * rider.useparcela.com/ shows /ride and rider.useparcela.com/wallet shows
 * /ride/wallet. Files and the API are shared with the main site.
 */
export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (!host.startsWith("rider.")) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/ride" || pathname.startsWith("/ride/")) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = pathname === "/" ? "/ride" : `/ride${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next's own files, the API and anything with a file extension (icons, fonts, images).
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
