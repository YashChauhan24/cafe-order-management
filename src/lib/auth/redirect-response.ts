export function redirectResponse(
  location: URL,
  status: 302 | 303,
): Response {
  return new Response(null, {
    status,
    headers: {
      Location: location.toString(),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export function redirectToPath(path: string, status: 302 | 303): Response {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Redirect path must be a same-origin path");
  }

  return new Response(null, {
    status,
    headers: {
      Location: path,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
