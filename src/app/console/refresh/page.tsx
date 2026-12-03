import RefreshSession from "./refresh-session";

export default function RefreshPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-surface p-7 text-center shadow-sm sm:p-9">
        <h1 className="text-2xl font-semibold">Your session needs a refresh</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Continue to securely renew your owner workspace session.
        </p>
        <RefreshSession />
      </section>
    </main>
  );
}
