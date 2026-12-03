import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { MenuCategory } from "@/lib/models/menu-category";
import { withTenantScope } from "@/lib/repositories/tenant-scope";
import {
  menuCategoryUpdateSchema,
  objectIdSchema,
} from "@/lib/validation/menu";

type RouteContext = {
  params: Promise<{ categoryId: string }>;
};

async function getCategoryId(params: RouteContext["params"]) {
  const { categoryId } = await params;
  const parsed = objectIdSchema.safeParse(categoryId);
  return parsed.success ? parsed.data : null;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const categoryId = await getCategoryId(params);
  if (!categoryId) {
    return Response.json({ error: "Category not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = menuCategoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid category details" }, { status: 400 });
  }

  const category = await MenuCategory.findOneAndUpdate(
    withTenantScope({ tenantId: staff.tenantId }, { _id: categoryId }),
    { $set: parsed.data },
    { new: true, runValidators: true },
  )
    .select("name sortOrder active")
    .lean()
    .exec();
  if (!category) {
    return Response.json({ error: "Category not found" }, { status: 404 });
  }

  return Response.json({
    id: category._id.toString(),
    name: category.name,
    sortOrder: category.sortOrder,
    active: category.active,
  });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const categoryId = await getCategoryId(params);
  if (!categoryId) {
    return Response.json({ error: "Category not found" }, { status: 404 });
  }

  const category = await MenuCategory.findOneAndUpdate(
    withTenantScope({ tenantId: staff.tenantId }, { _id: categoryId }),
    { $set: { active: false } },
    { new: true },
  )
    .select("_id")
    .lean()
    .exec();
  if (!category) {
    return Response.json({ error: "Category not found" }, { status: 404 });
  }

  return Response.json({ archived: true });
}
