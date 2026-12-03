import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { CUSTOMER_SESSION_COOKIE } from "@/lib/auth/constants";
import { getCustomerForSession } from "@/lib/auth/customer-session";

import SignOutButton from "./sign-out-button";

export default function CustomerAccountPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-8 text-foreground">
          <div className="mx-auto max-w-3xl py-16 text-muted">
            Loading your account...
          </div>
        </main>
      }
    >
      <CustomerAccount />
    </Suspense>
  );
}

async function CustomerAccount() {
  const token =
    (await cookies()).get(CUSTOMER_SESSION_COOKIE)?.value ?? null;
  const customer = await getCustomerForSession(token);

  if (!customer) {
    redirect("/account/login");
  }

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between border-b border-header-border bg-header-background px-5 py-5 text-header-foreground">
          <p className="text-sm font-semibold tracking-wide">CAFE OPS</p>
          <SignOutButton />
        </header>
        <section className="py-16">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Customer account
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">
            Welcome, {customer.name}
          </h1>
          <p className="mt-3 text-muted">{customer.email}</p>
          <p className="mt-8 max-w-xl leading-7 text-muted">
            Your account is ready. Order history will appear here as you order
            from participating cafes.
          </p>
        </section>
      </div>
    </main>
  );
}
