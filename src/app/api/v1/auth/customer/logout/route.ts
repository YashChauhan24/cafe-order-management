import { CUSTOMER_SESSION_COOKIE } from "@/lib/auth/constants";
import {
  clearCustomerSessionCookie,
} from "@/lib/auth/customer-cookies";
import { revokeCustomerSession } from "@/lib/auth/customer-session";
import { getCookie } from "@/lib/auth/cookies";
import { isSameOrigin } from "@/lib/auth/origin";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const token = getCookie(
    request.headers.get("cookie"),
    CUSTOMER_SESSION_COOKIE,
  );
  await revokeCustomerSession(token);

  const response = Response.json(
    { signedOut: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  return clearCustomerSessionCookie(response);
}
