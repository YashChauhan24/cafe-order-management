const workspaces = [
  {
    name: "Guest ordering",
    description: "Browse the menu, place an order, and follow its progress.",
  },
  {
    name: "Staff operations",
    description: "Manage the live order queue and keep service moving.",
  },
  {
    name: "Counter and insights",
    description: "Handle billing and give owners a clear view of operations.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-background px-6 py-10 text-foreground sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-header-border bg-header-background px-5 py-5 text-header-foreground">
          <p className="text-sm font-semibold tracking-wide">CAFE OPS</p>
          <p className="text-sm text-muted">Project foundation</p>
        </header>

        <section className="py-20 sm:py-28">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Cafe Order Management
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            A smoother day, from first order to final bill.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted">
            The foundation for a guest ordering experience, a live staff
            workspace, and clear counter operations.
          </p>
        </section>

        <section aria-label="Platform workspaces" className="grid gap-4 sm:grid-cols-3">
          {workspaces.map((workspace) => (
            <article
              key={workspace.name}
              className="rounded-2xl border border-border bg-surface p-6"
            >
              <h2 className="font-semibold">{workspace.name}</h2>
              <p className="mt-3 text-sm leading-6 text-muted">
                {workspace.description}
              </p>
            </article>
          ))}
        </section>

        <p className="mt-10 text-sm text-muted">
          Tenant-scoped menu data and QR-based public reads are in place. Owner
          sign-in is ready for the first owner account.
        </p>
        <a
          className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          href="/console/login"
        >
          Owner sign in
        </a>
        <a
          className="ml-3 mt-5 inline-flex rounded-lg border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-surface"
          href="/account/login"
        >
          Customer account
        </a>
      </div>
    </main>
  );
}
