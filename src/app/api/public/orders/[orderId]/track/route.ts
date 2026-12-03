import { Types } from "mongoose";
import { z } from "zod";

import { hashAuthValue } from "@/lib/auth/tokens";
import { Order } from "@/lib/models/order";
import { objectIdSchema } from "@/lib/validation/menu";
import { orderTrackingResponseSchema } from "@/lib/validation/order";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

const trackingTokenSchema = z.string().length(64).regex(/^[a-f\d]+$/i);

export async function GET(request: Request, { params }: RouteContext) {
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

  const order = await Order.findOne({
    _id: new Types.ObjectId(parsedOrderId.data),
    trackingTokenHash: hashAuthValue(
      "guest-order-tracking-verifier",
      parsedToken.data,
    ),
  })
    .select(
      "tableLabel status paymentMethod paymentStatus currency subtotalMinor taxMinor totalMinor items statusHistory createdAt",
    )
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
  if (!(order.createdAt instanceof Date)) {
    throw new Error("Order creation timestamp is missing");
  }

  const result = orderTrackingResponseSchema.safeParse({
    orderId: order._id.toString(),
    tableLabel: order.tableLabel,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    subtotalMinor: order.subtotalMinor,
    taxMinor: order.taxMinor,
    totalMinor: order.totalMinor,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineSubtotalMinor: item.lineSubtotalMinor,
      taxMinor: item.taxMinor,
      totalMinor: item.totalMinor,
      selectedVariant: item.selectedVariant ?? null,
      modifiers: item.modifiers.map((modifier) => ({
        groupName: modifier.groupName,
        name: modifier.name,
        priceMinor: modifier.priceMinor,
      })),
    })),
    statusHistory: order.statusHistory.map((entry) => ({
      status: entry.status,
      at: entry.at.toISOString(),
      note: entry.note ?? null,
    })),
    createdAt: order.createdAt.toISOString(),
  });
  if (!result.success) {
    throw new Error("Order data did not match the public tracking response");
  }

  return Response.json(result.data, {
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
