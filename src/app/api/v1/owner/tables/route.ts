import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { DiningTable } from "@/lib/models/dining-table";
import { Outlet } from "@/lib/models/outlet";
import { findAuthorizedOutlet } from "@/lib/repositories/staff-outlets";
import {
  withOutletScope,
  withTenantScope,
} from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";
import {
  tableCreateSchema,
  tableManagementResponseSchema,
} from "@/lib/validation/table";

export async function GET(request: Request) {
  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (staff.role !== "owner" && staff.role !== "manager") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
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
  if (requestedOutletId && !objectIdSchema.safeParse(requestedOutletId).success) {
    return Response.json({ error: "Invalid outlet" }, { status: 400 });
  }
  const selectedOutlet = requestedOutletId
    ? outlets.find((outlet) => outlet._id.toString() === requestedOutletId)
    : outlets[0];
  if (requestedOutletId && !selectedOutlet) {
    return Response.json({ error: "Outlet not found" }, { status: 404 });
  }

  const tables = selectedOutlet
    ? await DiningTable.find(
        withOutletScope(
          {
            tenantId: staff.tenantId,
            outletId: selectedOutlet._id,
          },
          {},
        ),
      )
        .select("label qrToken active")
        .sort({ label: 1 })
        .lean()
        .exec()
    : [];
  const result = tableManagementResponseSchema.safeParse({
    role: staff.role,
    outlets: outlets.map((outlet) => ({
      id: outlet._id.toString(),
      name: outlet.name,
    })),
    selectedOutletId: selectedOutlet?._id.toString() ?? null,
    tables: tables.map((table) => ({
      id: table._id.toString(),
      label: table.label,
      qrToken: table.qrToken,
      active: table.active,
    })),
  });
  if (!result.success) {
    throw new Error("Table data did not match the table management response");
  }

  return Response.json(result.data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = tableCreateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid table details" }, { status: 400 });
  }

  const outlet = await findAuthorizedOutlet(
    staff,
    new Types.ObjectId(parsed.data.outletId),
  );
  if (!outlet) {
    return Response.json({ error: "Outlet not found" }, { status: 404 });
  }

  try {
    const table = await DiningTable.create({
      tenantId: staff.tenantId,
      outletId: outlet._id,
      label: parsed.data.label,
    });
    return Response.json(
      {
        id: table._id.toString(),
        label: table.label,
        qrToken: table.qrToken,
        active: table.active,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === 11000
    ) {
      return Response.json(
        { error: "A table with that label already exists in this outlet." },
        { status: 409 },
      );
    }
    throw error;
  }
}
