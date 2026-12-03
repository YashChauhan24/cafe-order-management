import { createHash } from "node:crypto";
import { z } from "zod";

import { AuthHttpError } from "@/lib/auth/errors";
import { consumeAuthRateLimit } from "@/lib/auth/rate-limit";
import { isSameOrigin } from "@/lib/auth/origin";
import {
  OrderPlacementError,
  placeGuestOrder,
} from "@/lib/orders/place-order";
import { orderCreateSchema, orderCreateResponseSchema } from "@/lib/validation/order";

const idempotencyKeySchema = z.string().uuid();

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedBody = orderCreateSchema.safeParse(body);
  if (!parsedBody.success) {
    return Response.json({ error: "Invalid order details" }, { status: 400 });
  }

  const idempotencyKey = idempotencyKeySchema.safeParse(
    request.headers.get("idempotency-key"),
  );
  if (!idempotencyKey.success) {
    return Response.json(
      { error: "A valid Idempotency-Key header is required." },
      { status: 400 },
    );
  }

  try {
    const rateLimitKey = createHash("sha256")
      .update(parsedBody.data.qrToken)
      .digest("hex");
    await consumeAuthRateLimit("guest-order-create", rateLimitKey);
    const placed = await placeGuestOrder(
      parsedBody.data,
      idempotencyKey.data,
    );
    const result = orderCreateResponseSchema.safeParse(placed.data);
    if (!result.success) {
      throw new Error("Order data did not match the order response contract");
    }

    return Response.json(result.data, {
      status: placed.created ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      const headers = new Headers({ "Cache-Control": "no-store" });
      if (error.retryAfterSeconds) {
        headers.set("Retry-After", String(error.retryAfterSeconds));
      }
      return Response.json(
        { error: error.message },
        { status: error.status, headers },
      );
    }
    if (error instanceof OrderPlacementError) {
      return Response.json(
        { error: error.message },
        {
          status: error.status,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
    throw error;
  }
}
