import { authorizeConsoleRequest } from "@/lib/auth/authorization";
import { isSameOrigin } from "@/lib/auth/origin";
import { MenuCategory } from "@/lib/models/menu-category";
import { menuCategoryCreateSchema } from "@/lib/validation/menu";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const staff = await authorizeConsoleRequest(request, ["owner"]);
  if (!staff) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = menuCategoryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid category details" }, { status: 400 });
  }

  const category = await MenuCategory.create({
    tenantId: staff.tenantId,
    ...parsed.data,
  });

  return Response.json(
    {
      id: category._id.toString(),
      name: category.name,
      sortOrder: category.sortOrder,
      active: category.active,
    },
    { status: 201 },
  );
}
