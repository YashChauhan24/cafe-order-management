import { connection } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";

import { isSameOrigin } from "@/lib/auth/origin";
import { hashAuthValue } from "@/lib/auth/tokens";
import { Order } from "@/lib/models/order";
import { connectToDatabase } from "@/lib/mongodb";
import {
  createOrderEventStream,
  guestOrderEventsChannel,
} from "@/lib/orders/live-updates";
import { objectIdSchema } from "@/lib/validation/menu";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

const trackingTokenSchema = z.string().length(64).regex(/^[a-f\d]+$/i);

export async function GET(request: Request, { params }: RouteContext) {
  await connection();

  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "Invalid request origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { orderId: rawOrderId } = await params;
  const parsedOrderId = objectIdSchema.safeParse(rawOrderId);
  const token = new URL(request.url).searchParams.get("token");
  const parsedToken = trackingTokenSchema.safeParse(token);
  if (!parsedOrderId.success || !parsedToken.success) {
    return Response.json(
      { error: "Order not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }

  await connectToDatabase();
  const order = await Order.findOne({
    _id: new Types.ObjectId(parsedOrderId.data),
    trackingTokenHash: hashAuthValue(
      "guest-order-tracking-verifier",
      parsedToken.data,
    ),
  })
    .select("tenantId")
    .lean()
    .exec();
  if (!order) {
    return Response.json(
      { error: "Order not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }

  try {
    return await createOrderEventStream(
      request,
      [
        guestOrderEventsChannel(
          order.tenantId.toString(),
          order._id.toString(),
        ),
      ],
      { "Referrer-Policy": "no-referrer" },
    );
  } catch {
    console.error(
      "Guest order event stream unavailable; tracking polling remains active.",
    );
    return Response.json(
      { error: "Live order updates are temporarily unavailable." },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }
}
