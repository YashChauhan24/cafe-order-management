import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth/constants";
import { verifyConsoleAccessToken } from "@/lib/auth/tokens";

export async function proxy(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const claims = accessToken
    ? await verifyConsoleAccessToken(accessToken)
    : null;

  if (claims && (claims.role === "owner" || claims.role === "manager")) {
    return NextResponse.next();
  }

  const destination = request.cookies.has(REFRESH_COOKIE)
    ? "/console/refresh"
    : "/console/login";
  return NextResponse.redirect(new URL(destination, request.url));
}

export const config = {
  matcher: ["/console/owner/:path*", "/console/orders/:path*"],
};
