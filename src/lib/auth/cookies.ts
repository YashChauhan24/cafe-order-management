import {
  ACCESS_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
} from "./constants";

export function getCookie(
  cookieHeader: string | null,
  name: string,
): string | null {
  const cookie = cookieHeader
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  return cookie ? cookie.slice(name.length + 1) : null;
}

export function setConsoleCookies(
  response: Response,
  accessToken: string,
  refreshToken: string,
): Response {
  const secure = process.env.NODE_ENV === "production";
  response.headers.append(
    "Set-Cookie",
    `${ACCESS_COOKIE}=${accessToken}; Path=/; Max-Age=${ACCESS_TOKEN_TTL_SECONDS}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`,
  );
  response.headers.append(
    "Set-Cookie",
    `${REFRESH_COOKIE}=${refreshToken}; Path=/api/v1/auth/owner; Max-Age=${REFRESH_TOKEN_TTL_SECONDS}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`,
  );

  return response;
}

export function clearConsoleCookies(response: Response): Response {
  const secure = process.env.NODE_ENV === "production";
  const suffix = `; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
  response.headers.append("Set-Cookie", `${ACCESS_COOKIE}=; Path=/${suffix}`);
  response.headers.append(
    "Set-Cookie",
    `${REFRESH_COOKIE}=; Path=/api/v1/auth/owner${suffix}`,
  );
  return response;
}
