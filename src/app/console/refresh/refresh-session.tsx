"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RefreshSession() {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function refreshSession() {
    setIsRefreshing(true);
    setError("");

    try {
      const response = await fetch("/api/v1/auth/owner/refresh", {
        method: "POST",
      });

      if (!response.ok) {
        router.replace("/console/login");
        return;
      }

      router.replace("/console/owner");
    } catch {
      setError("Could not renew your session. Check your connection.");
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <div className="mt-6">
      {error ? (
        <p className="mb-4 text-sm text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      ) : null}
      <button
        className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isRefreshing}
        onClick={refreshSession}
        type="button"
      >
        {isRefreshing ? "Refreshing..." : "Continue"}
      </button>
    </div>
  );
}
