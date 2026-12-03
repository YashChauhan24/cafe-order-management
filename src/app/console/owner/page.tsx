import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_COOKIE } from "@/lib/auth/constants";
import { authorizeConsoleToken } from "@/lib/auth/authorization";

import LogoutButton from "./logout-button";

export default function OwnerWorkspacePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
          <div className="mx-auto max-w-5xl py-16 text-muted">
            Loading your workspace...
          </div>
        </main>
      }
    >
      <OwnerWorkspace />
    </Suspense>
  );
}

async function OwnerWorkspace() {
  const accessToken = (await cookies()).get(ACCESS_COOKIE)?.value ?? null;
  const staff = await authorizeConsoleToken(accessToken, ["owner", "manager"]);

  if (!staff) {
    redirect("/console/login");
  }

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-header-border bg-header-background px-5 py-5 text-header-foreground">
          <div>
            <p className="text-sm font-semibold tracking-wide">CAFE OPS</p>
            <p className="mt-1 text-xs capitalize text-muted">{staff.role}</p>
          </div>
          <LogoutButton />
        </header>

        <section className="py-16">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Owner workspace
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">
            Welcome to your cafe console
          </h1>
          <p className="mt-4 max-w-2xl leading-7 text-muted">
            Your account is securely signed in. Menu and outlet management are
            the next workspace features.
          </p>
        </section>
      </div>
    </main>
  );
}
