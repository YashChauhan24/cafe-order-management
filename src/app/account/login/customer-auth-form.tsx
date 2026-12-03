"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type AuthResponse = {
  authenticated?: boolean;
  verificationRequired?: boolean;
  verificationSent?: boolean;
  error?: string;
};

async function readResponse(response: Response): Promise<AuthResponse> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") {
      return {};
    }

    return {
      authenticated:
        "authenticated" in body && body.authenticated === true,
      verificationRequired:
        "verificationRequired" in body && body.verificationRequired === true,
      verificationSent:
        "verificationSent" in body && body.verificationSent === true,
      error: "error" in body && typeof body.error === "string"
        ? body.error
        : undefined,
    };
  } catch {
    return {};
  }
}

export default function CustomerAuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [verificationPending, setVerificationPending] = useState(false);
  const [error, setError] = useState("");
  const [resendMessage, setResendMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/v1/auth/customer/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "register"
            ? { name, email, password }
            : { email, password },
        ),
      });
      const result = await readResponse(response);

      if (mode === "register" && result.verificationRequired) {
        setVerificationPending(true);
        setPassword("");
        if (!response.ok) {
          setError(
            result.error ??
              "Your account was created, but the verification email could not be sent.",
          );
        }
        return;
      }

      if (mode === "login" && result.verificationRequired) {
        setVerificationPending(true);
        setPassword("");
        return;
      }

      if (!response.ok) {
        throw new Error(result.error ?? "Could not sign in. Please try again.");
      }

      if (mode === "login" && result.authenticated) {
        router.replace("/account");
        return;
      }

      throw new Error("The server returned an unexpected sign-in response.");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Could not sign in. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function resendVerification() {
    setError("");
    setResendMessage("");
    setIsResending(true);

    try {
      const response = await fetch(
        "/api/v1/auth/customer/resend-verification",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        },
      );
      const result = await readResponse(response);
      if (!response.ok) {
        throw new Error(
          result.error ?? "Could not send another verification email.",
        );
      }
      setResendMessage(
        "If a pending account uses this email, a new verification link has been sent.",
      );
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Could not send another verification email.",
      );
    } finally {
      setIsResending(false);
    }
  }

  if (verificationPending) {
    return (
      <section className="mt-8 space-y-4" aria-live="polite">
        <h2 className="text-xl font-semibold">Check your inbox</h2>
        <p className="text-sm leading-6 text-muted">
          Verify <strong>{email}</strong> before signing in. Check your inbox
          for a link, or request a new one below.
        </p>
        {error ? (
          <p className="text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        ) : null}
        {resendMessage ? (
          <p className="text-sm text-muted" role="status">
            {resendMessage}
          </p>
        ) : null}
        <button
          className="w-full rounded-lg border border-border px-4 py-3 font-semibold transition-colors hover:bg-accent-subtle disabled:opacity-60"
          disabled={isResending}
          onClick={resendVerification}
          type="button"
        >
          {isResending ? "Sending..." : "Resend verification email"}
        </button>
        <button
          className="w-full text-sm font-medium text-primary underline-offset-4 hover:underline"
          onClick={() => {
            setVerificationPending(false);
            setMode("login");
            setError("");
          }}
          type="button"
        >
          Back to sign in
        </button>
      </section>
    );
  }

  const pageError = searchParams.get("error");

  return (
    <div className="mt-8 space-y-6">
      {pageError === "google" ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          Google sign-in could not be completed. Please try again.
        </p>
      ) : null}
      {pageError === "configuration" ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          Google sign-in is not configured yet. Please try again later.
        </p>
      ) : null}
      {pageError === "verification" ? (
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          That verification link is invalid or expired. Sign in with your email
          and password to request a new one.
        </p>
      ) : null}
      {searchParams.get("verified") === "1" ? (
        <p className="text-sm text-green-800 dark:text-green-300" role="status">
          Email verified. You can now sign in.
        </p>
      ) : null}

      <a
        className="flex w-full items-center justify-center gap-3 rounded-lg border border-border bg-surface-raised px-4 py-3 font-semibold transition-colors hover:bg-accent-subtle"
        href="/api/v1/auth/customer/google"
      >
        <span aria-hidden="true" className="text-lg font-bold text-primary">
          G
        </span>
        Continue with Google
      </a>

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
        <span className="h-px flex-1 bg-border" />
        or use email and password
        <span className="h-px flex-1 bg-border" />
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        {mode === "register" ? (
          <label className="block space-y-2 text-sm font-medium">
            Name
            <input
              autoComplete="name"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
        ) : null}
        <label className="block space-y-2 text-sm font-medium">
          Email
          <input
            autoComplete="email"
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
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-normal outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            maxLength={1024}
            minLength={mode === "register" ? 12 : 1}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          {mode === "register" ? (
            <span className="block text-xs font-normal text-muted">
              Use at least 12 characters.
            </span>
          ) : null}
        </label>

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
            : mode === "register"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        {mode === "register" ? "Already have an account?" : "New customer?"}{" "}
        <button
          className="font-medium text-primary underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === "register" ? "login" : "register");
            setError("");
          }}
          type="button"
        >
          {mode === "register" ? "Sign in" : "Create an account"}
        </button>
      </p>
      <p className="text-center text-xs leading-5 text-muted">
        Your account works across participating cafes. Cafe selection is handled
        when you open a cafe&apos;s menu or scan its QR code.
      </p>
    </div>
  );
}
