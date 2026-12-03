"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function signOut() {
    setError("");
    try {
      const response = await fetch("/api/v1/auth/customer/logout", {
        method: "POST",
      });
      if (!response.ok) {
        throw new Error("Sign-out request failed");
      }
      router.replace("/account/login");
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }

  return (
    <div className="text-right">
      {error ? (
        <p className="mb-1 text-xs text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}
      <button
        className="rounded-lg border border-header-border px-4 py-2 text-sm font-medium transition-colors hover:bg-surface"
        onClick={signOut}
        type="button"
      >
        Sign out
      </button>
    </div>
  );
}
