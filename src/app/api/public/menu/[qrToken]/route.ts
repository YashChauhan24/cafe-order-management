import { findPublicMenuByQrToken } from "@/lib/repositories/public-menu";

export async function GET(
  _request: Request,
  context: { params: Promise<{ qrToken: string }> },
) {
  const { qrToken } = await context.params;
  const menu = await findPublicMenuByQrToken(qrToken);

  if (!menu) {
    return Response.json(
      { error: "Menu not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(menu, {
    headers: { "Cache-Control": "no-store" },
  });
}
