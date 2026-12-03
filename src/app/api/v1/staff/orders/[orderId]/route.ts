import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { Order } from "@/lib/models/order";
import { publishOrderChanged } from "@/lib/orders/live-updates";
import { getAllowedPreviousStatuses } from "@/lib/orders/status";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";
import {
  staffOrderStatusUpdateResponseSchema,
  staffOrderStatusUpdateSchema,
} from "@/lib/validation/staff-order";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orderId: rawOrderId } = await params;
  const parsedOrderId = objectIdSchema.safeParse(rawOrderId);
  if (!parsedOrderId.success) {
    return Response.json({ error: "Order not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedBody = staffOrderStatusUpdateSchema.safeParse(body);
  if (!parsedBody.success) {
    return Response.json({ error: "Invalid order status" }, { status: 400 });
  }

  const { status } = parsedBody.data;
  const previousStatuses = getAllowedPreviousStatuses(status);
  const orderScope = withTenantScope(
    { tenantId: staff.tenantId },
    {
      _id: new Types.ObjectId(parsedOrderId.data),
      ...(staff.role === "owner"
        ? {}
        : { outletId: { $in: staff.outletIds } }),
    },
  );

  const order = await Order.findOneAndUpdate(
    { ...orderScope, status: { $in: previousStatuses } },
    {
      $set: { status },
      $push: {
        statusHistory: {
          status,
          actorType: "staff",
          actorId: staff.staffUserId,
          at: new Date(),
        },
      },
    },
    { new: true, runValidators: true },
  )
    .select("_id outletId status updatedAt")
    .lean()
    .exec();

  if (!order) {
    const exists = await Order.exists(orderScope).exec();
    return Response.json(
      {
        error: exists
          ? "The order status has changed. Refresh the queue before updating it."
          : "Order not found",
      },
      {
        status: exists ? 409 : 404,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  if (!(order.updatedAt instanceof Date)) {
    throw new Error("Order update timestamp is missing");
  }

  await publishOrderChanged({
    tenantId: staff.tenantId.toString(),
    outletId: order.outletId.toString(),
    orderId: order._id.toString(),
  });

  const result = staffOrderStatusUpdateResponseSchema.safeParse({
    orderId: order._id.toString(),
    status: order.status,
    updatedAt: order.updatedAt.toISOString(),
  });
  if (!result.success) {
    throw new Error("Order data did not match the status update response");
  }

  return Response.json(result.data, {
    headers: { "Cache-Control": "no-store" },
  });
}
