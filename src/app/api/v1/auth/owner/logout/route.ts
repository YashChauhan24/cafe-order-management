import { getCookie, clearConsoleCookies } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/constants";
import { isSameOrigin } from "@/lib/auth/origin";
import { hashAuthValue } from "@/lib/auth/tokens";
import { AuthSession } from "@/lib/models/auth-session";
import { connectToDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const refreshToken = getCookie(
    request.headers.get("cookie"),
    REFRESH_COOKIE,
  );
  if (refreshToken) {
    await connectToDatabase();
    await AuthSession.updateOne(
      {
        refreshTokenHash: hashAuthValue("refresh-token", refreshToken),
        revokedAt: null,
      },
      { $set: { revokedAt: new Date() } },
    ).exec();
  }

  return clearConsoleCookies(Response.json({ signedOut: true }));
}
