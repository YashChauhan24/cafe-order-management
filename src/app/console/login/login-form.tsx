"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type LoginResponse = {
  challengeId?: string;
  error?: string;
};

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
    };
  } catch {
    return {};
  }
}

export default function LoginForm() {
  const router = useRouter();
  const [tenantSlug, setTenantSlug] = useState("");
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
      const response = await fetch(
        challengeId
          ? "/api/v1/auth/owner/verify-otp"
          : "/api/v1/auth/owner/request-otp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            challengeId
              ? { tenantSlug, challengeId, code }
              : { tenantSlug, email, password },
          ),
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
            Cafe ID
            <input
              autoComplete="organization"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              maxLength={80}
              onChange={(event) => setTenantSlug(event.target.value)}
              required
              value={tenantSlug}
            />
          </label>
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
            WhatsApp verification code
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
