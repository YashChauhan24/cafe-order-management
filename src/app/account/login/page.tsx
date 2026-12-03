import { Suspense } from "react";

import CustomerAuthForm from "./customer-auth-form";

export default function CustomerLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-surface p-7 shadow-sm sm:p-9">
        <p className="text-sm font-semibold tracking-wide text-accent">
          CAFE OPS
        </p>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          Your customer account
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Sign in to see your account and order history, or create a new account
          with Google or your email address.
        </p>
        <Suspense
          fallback={
            <div className="mt-8 h-12 animate-pulse rounded-lg bg-accent-subtle" />
          }
        >
          <CustomerAuthForm />
        </Suspense>
      </section>
    </main>
  );
}
