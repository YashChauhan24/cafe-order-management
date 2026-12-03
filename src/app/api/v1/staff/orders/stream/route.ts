import { connection } from "next/server";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { Outlet } from "@/lib/models/outlet";
import {
  createOrderEventStream,
  staffOrderEventsChannel,
} from "@/lib/orders/live-updates";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";

export async function GET(request: Request) {
  await connection();

  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "Invalid request origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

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
    .select("_id")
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
  if (authorizedOutletIds.length === 0) {
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const channels = authorizedOutletIds.map((outletId) =>
    staffOrderEventsChannel(staff.tenantId.toString(), outletId.toString()),
  );
  try {
    return await createOrderEventStream(request, channels);
  } catch {
    console.error(
      "Staff order event stream unavailable; queue polling remains active.",
    );
    return Response.json(
      { error: "Live order updates are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
