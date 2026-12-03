import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { Order } from "@/lib/models/order";
import { Outlet } from "@/lib/models/outlet";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";
import { staffOrderQueueResponseSchema } from "@/lib/validation/staff-order";

const activeOrderStatuses = ["placed", "accepted", "preparing", "ready"] as const;

export async function GET(request: Request) {
  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const outlets = await Outlet.find(
    withTenantScope(
      { tenantId: staff.tenantId },
      staff.role === "owner" ? {} : { _id: { $in: staff.outletIds } },
    ),
  )
    .select("name")
    .sort({ name: 1 })
    .lean()
    .exec();

  const requestedOutletId = new URL(request.url).searchParams.get("outletId");
  if (
    requestedOutletId !== null &&
    !objectIdSchema.safeParse(requestedOutletId).success
  ) {
    return Response.json(
      { error: "Invalid outlet" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const selectedOutlet = requestedOutletId
    ? outlets.find((outlet) => outlet._id.toString() === requestedOutletId)
    : null;
  if (requestedOutletId && !selectedOutlet) {
    return Response.json(
      { error: "Outlet not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const authorizedOutletIds = selectedOutlet
    ? [selectedOutlet._id]
    : outlets.map((outlet) => outlet._id);
  const orders = authorizedOutletIds.length
    ? await Order.find(
        withTenantScope(
          { tenantId: staff.tenantId },
          {
            outletId: { $in: authorizedOutletIds },
            status: { $in: activeOrderStatuses },
          },
        ),
      )
        .select(
          "outletId tableLabel status currency totalMinor items.name items.quantity items.selectedVariant items.modifiers.groupName items.modifiers.name createdAt",
        )
        .sort({ createdAt: 1 })
        .limit(100)
        .lean()
        .exec()
    : [];
  const outletNames = new Map(
    outlets.map((outlet) => [outlet._id.toString(), outlet.name]),
  );

  const result = staffOrderQueueResponseSchema.safeParse({
    outlets: outlets.map((outlet) => ({
      id: outlet._id.toString(),
      name: outlet.name,
    })),
    selectedOutletId: selectedOutlet?._id.toString() ?? null,
    orders: orders.map((order) => {
      if (!(order.createdAt instanceof Date)) {
        throw new Error("Order creation timestamp is missing");
      }

      const outletName = outletNames.get(order.outletId.toString());
      if (!outletName) {
        throw new Error("Order outlet is missing from the authorized outlets");
      }

      return {
        id: order._id.toString(),
        outletName,
        tableLabel: order.tableLabel,
        status: order.status,
        currency: order.currency,
        totalMinor: order.totalMinor,
        items: order.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          selectedVariant: item.selectedVariant?.name ?? null,
          modifiers: item.modifiers.map((modifier) => ({
            groupName: modifier.groupName,
            name: modifier.name,
          })),
        })),
        createdAt: order.createdAt.toISOString(),
      };
    }),
  });
  if (!result.success) {
    throw new Error("Order data did not match the order queue response");
  }

  return Response.json(result.data, {
    headers: { "Cache-Control": "no-store" },
  });
}
