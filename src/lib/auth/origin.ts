export function isSameOrigin(request: Request): boolean {
  try {
    const requestUrl = new URL(request.url);
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ??
      request.headers.get("host");
    const forwardedProtocol = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    const protocol = forwardedProtocol
      ? `${forwardedProtocol}:`
      : requestUrl.protocol;

    if (protocol !== "http:" && protocol !== "https:") {
      return false;
    }

    if (process.env.NODE_ENV === "production" && protocol !== "https:") {
      return false;
    }

    const origin = request.headers.get("origin");
    if (!origin) {
      return true;
    }

    const requestOrigin = host
      ? new URL(`${protocol}//${host}`).origin
      : requestUrl.origin;
    return new URL(origin).origin === requestOrigin;
  } catch {
    return false;
  }
}
