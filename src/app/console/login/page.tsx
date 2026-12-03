import LoginForm from "./login-form";

export default function OwnerLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-surface p-7 shadow-sm sm:p-9">
        <p className="text-sm font-semibold tracking-wide text-accent">
          CAFE OPS
        </p>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">
          Owner sign in
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Sign in with your cafe account. We&apos;ll send a verification code
          to your registered WhatsApp number.
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
