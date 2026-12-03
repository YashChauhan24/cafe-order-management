import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { DiningTable } from "@/lib/models/dining-table";
import { findAuthorizedTable } from "@/lib/repositories/staff-outlets";
import { withOutletScope } from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";
import { tableUpdateSchema } from "@/lib/validation/table";

type RouteContext = {
  params: Promise<{ tableId: string }>;
};

async function getAuthorizedTable(
  request: Request,
  params: RouteContext["params"],
) {
  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return { response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { tableId: rawTableId } = await params;
  const parsedId = objectIdSchema.safeParse(rawTableId);
  if (!parsedId.success) {
    return { response: Response.json({ error: "Table not found" }, { status: 404 }) };
  }

  const table = await findAuthorizedTable(
    staff,
    new Types.ObjectId(parsedId.data),
  );
  if (!table) {
    return { response: Response.json({ error: "Table not found" }, { status: 404 }) };
  }

  return { staff, table };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const access = await getAuthorizedTable(request, params);
  if ("response" in access) {
    return access.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = tableUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid table details" }, { status: 400 });
  }

  const table = await DiningTable.findOneAndUpdate(
    withOutletScope(access.table.scope, { _id: access.table._id }),
    { $set: parsed.data },
    { new: true, runValidators: true },
  )
    .select("label active")
    .lean()
    .exec();
  if (!table) {
    return Response.json({ error: "Table not found" }, { status: 404 });
  }

  return Response.json({
    id: table._id.toString(),
    label: table.label,
    active: table.active,
  });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const access = await getAuthorizedTable(request, params);
  if ("response" in access) {
    return access.response;
  }

  const table = await DiningTable.findOneAndUpdate(
    withOutletScope(access.table.scope, { _id: access.table._id }),
    { $set: { active: false } },
    { new: true },
  )
    .select("_id")
    .lean()
    .exec();
  if (!table) {
    return Response.json({ error: "Table not found" }, { status: 404 });
  }

  return Response.json({ archived: true });
}
