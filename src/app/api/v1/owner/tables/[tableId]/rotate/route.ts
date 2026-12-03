import { randomBytes } from "node:crypto";
import { Types } from "mongoose";

import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { DiningTable } from "@/lib/models/dining-table";
import { findAuthorizedTable } from "@/lib/repositories/staff-outlets";
import { withOutletScope } from "@/lib/repositories/tenant-scope";
import { objectIdSchema } from "@/lib/validation/menu";

type RouteContext = {
  params: Promise<{ tableId: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner", "manager"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tableId: rawTableId } = await params;
  const parsedId = objectIdSchema.safeParse(rawTableId);
  if (!parsedId.success) {
    return Response.json({ error: "Table not found" }, { status: 404 });
  }

  const tableId = new Types.ObjectId(parsedId.data);
  const table = await findAuthorizedTable(staff, tableId);
  if (!table) {
    return Response.json({ error: "Table not found" }, { status: 404 });
  }
  if (!table.active) {
    return Response.json(
      { error: "Restore this table before rotating its QR code." },
      { status: 409 },
    );
  }

  const updatedTable = await DiningTable.findOneAndUpdate(
    withOutletScope(table.scope, { _id: table._id, active: true }),
    { $set: { qrToken: randomBytes(24).toString("base64url") } },
    { new: true, runValidators: true },
  )
    .select("qrToken")
    .lean()
    .exec();
  if (!updatedTable) {
    return Response.json({ error: "Table not found" }, { status: 404 });
  }

  return Response.json({ qrToken: updatedTable.qrToken });
}
