import { connection } from "next/server";

import {
  getOwnerLoginPublicKey,
  OwnerLoginCryptoConfigError,
} from "@/lib/auth/owner-login-crypto";

export async function GET() {
  await connection();

  try {
    return Response.json(
      { publicKey: getOwnerLoginPublicKey() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (!(error instanceof OwnerLoginCryptoConfigError)) {
      throw error;
    }

    console.error("Owner login encryption key is unavailable.");
    return Response.json(
      { error: "Secure sign-in is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
