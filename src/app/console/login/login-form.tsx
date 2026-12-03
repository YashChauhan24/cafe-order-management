"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type LoginResponse = {
  challengeId?: string;
  error?: string;
  publicKey?: string;
};

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Secure sign-in is temporarily unavailable.");
  }

  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function encodeBase64Url(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function readResponse(response: Response): Promise<LoginResponse> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") {
      return {};
    }

    return {
      challengeId:
        "challengeId" in body && typeof body.challengeId === "string"
          ? body.challengeId
          : undefined,
      error:
        "error" in body && typeof body.error === "string"
          ? body.error
          : undefined,
      publicKey:
        "publicKey" in body && typeof body.publicKey === "string"
          ? body.publicKey
          : undefined,
    };
  } catch {
    return {};
  }
}

async function encryptOwnerSecret(
  secret: string,
): Promise<{ encryptedKey: string; iv: string; ciphertext: string }> {
  const keyResponse = await fetch("/api/v1/auth/owner/encryption-key", {
    cache: "no-store",
  });
  const keyResult = await readResponse(keyResponse);
  if (!keyResponse.ok || !keyResult.publicKey) {
    throw new Error(
      keyResult.error ?? "Secure sign-in is temporarily unavailable.",
    );
  }

  const publicKey = await crypto.subtle.importKey(
    "spki",
    decodeBase64Url(keyResult.publicKey),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  try {
    const aesKey = await crypto.subtle.importKey(
      "raw",
      rawKey,
      { name: "AES-GCM" },
      true,
      ["encrypt"],
    );
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      new TextEncoder().encode(secret),
    );
    const encryptedKey = await crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      publicKey,
      rawKey,
    );

    return {
      encryptedKey: encodeBase64Url(encryptedKey),
      iv: encodeBase64Url(iv.buffer),
      ciphertext: encodeBase64Url(ciphertext),
    };
  } finally {
    rawKey.fill(0);
  }
}

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const encryptedSecret = await encryptOwnerSecret(
        challengeId ? code : password,
      );
      const body = challengeId
        ? { challengeId, encryptedCode: encryptedSecret }
        : { email, encryptedPassword: encryptedSecret };
      const response = await fetch(
        challengeId
          ? "/api/v1/auth/owner/verify-otp"
          : "/api/v1/auth/owner/request-otp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(result.error ?? "Sign-in failed. Please try again.");
      }

      if (challengeId) {
        router.push("/console/owner");
        return;
      }

      if (!result.challengeId) {
        throw new Error("Could not start sign-in. Please try again.");
      }

      setChallengeId(result.challengeId);
      setPassword("");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function startOver() {
    setChallengeId(null);
    setCode("");
    setError("");
  }

  return (
    <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
      {!challengeId ? (
        <>
          <label className="block space-y-2 text-sm font-medium">
            Email
            <input
              autoComplete="username"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Password
            <input
              autoComplete="current-password"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              maxLength={1024}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
        </>
      ) : (
        <>
          <label className="block space-y-2 text-sm font-medium">
            Email verification code
            <input
              autoComplete="one-time-code"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal tracking-[0.3em] outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              pattern="\d{6}"
              required
              value={code}
            />
          </label>
          <button
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            onClick={startOver}
            type="button"
          >
            Use a different account
          </button>
        </>
      )}

      {error ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      <button
        className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting
          ? "Please wait..."
          : challengeId
            ? "Verify and sign in"
            : "Continue"}
      </button>
    </form>
  );
}
