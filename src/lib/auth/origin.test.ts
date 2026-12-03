import { afterEach, describe, expect, it, vi } from "vitest";

import { isSameOrigin } from "./origin";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("same-origin validation", () => {
  it("uses the incoming host when Next normalizes the request URL", () => {
    const request = new Request("http://localhost:3000/api/auth", {
      headers: {
        host: "127.0.0.1:3000",
        origin: "http://127.0.0.1:3000",
      },
    });

    expect(isSameOrigin(request)).toBe(true);
  });

  it("uses the forwarded host and protocol behind an HTTPS proxy", () => {
    const request = new Request("http://internal:3000/api/auth", {
      headers: {
        host: "internal:3000",
        origin: "https://cafe.example",
        "x-forwarded-host": "cafe.example",
        "x-forwarded-proto": "https",
      },
    });

    expect(isSameOrigin(request)).toBe(true);
  });

  it("rejects a foreign origin", () => {
    const request = new Request("https://cafe.example/api/auth", {
      headers: {
        host: "cafe.example",
        origin: "https://attacker.example",
      },
    });

    expect(isSameOrigin(request)).toBe(false);
  });

  it("rejects non-HTTPS requests in production, even without an origin header", () => {
    vi.stubEnv("NODE_ENV", "production");

    expect(isSameOrigin(new Request("http://cafe.example/api/auth"))).toBe(
      false,
    );
  });

  it("accepts HTTPS forwarded by a production proxy", () => {
    vi.stubEnv("NODE_ENV", "production");

    const request = new Request("http://internal:3000/api/auth", {
      headers: {
        host: "internal:3000",
        "x-forwarded-host": "cafe.example",
        "x-forwarded-proto": "https",
      },
    });

    expect(isSameOrigin(request)).toBe(true);
  });
});
