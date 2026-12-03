"use client";

import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
  tableManagementResponseSchema,
  type TableManagementData,
} from "@/lib/validation/table";

async function sendMutation(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: Record<string, unknown>,
) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null);
    const message =
      typeof result === "object" &&
      result !== null &&
      "error" in result &&
      typeof result.error === "string"
        ? result.error
        : "The change could not be saved.";
    throw new Error(message);
  }
}

export default function TableManagement() {
  const [data, setData] = useState<TableManagementData | null>(null);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [qrTableId, setQrTableId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTables = useCallback(async (outletId = "") => {
    setLoading(true);
    setError("");

    try {
      const query = outletId
        ? `?outletId=${encodeURIComponent(outletId)}`
        : "";
      const response = await fetch(`/api/v1/owner/tables${query}`);
      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your console session has expired. Sign in again to continue."
            : "Table data could not be loaded.",
        );
      }

      const parsed = tableManagementResponseSchema.safeParse(
        await response.json(),
      );
      if (!parsed.success) {
        throw new Error("The server returned invalid table data.");
      }

      setData(parsed.data);
      setSelectedOutletId(parsed.data.selectedOutletId ?? "");
      if (
        qrTableId &&
        !parsed.data.tables.some((table) => table.id === qrTableId)
      ) {
        setQrTableId("");
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Table data could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [qrTableId]);

  useEffect(() => {
    let active = true;

    void fetch("/api/v1/owner/tables")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Your console session has expired. Sign in again to continue."
              : "Table data could not be loaded.",
          );
        }

        const parsed = tableManagementResponseSchema.safeParse(
          await response.json(),
        );
        if (!parsed.success) {
          throw new Error("The server returned invalid table data.");
        }
        return parsed.data;
      })
      .then((result) => {
        if (active) {
          setData(result);
          setSelectedOutletId(result.selectedOutletId ?? "");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Table data could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function mutate(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: Record<string, unknown>,
    successMessage = "Changes saved.",
  ) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await sendMutation(url, method, body);
      await loadTables(selectedOutletId);
      setNotice(successMessage);
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "The change could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCreateTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOutletId) {
      setError("Create or assign an outlet before adding tables.");
      return;
    }

    const form = new FormData(event.currentTarget);
    void mutate(
      "/api/v1/owner/tables",
      "POST",
      {
        outletId: selectedOutletId,
        label: String(form.get("label") ?? ""),
      },
      "Table created with a new QR code.",
    );
    event.currentTarget.reset();
  }

  function handleRenameTable(
    event: FormEvent<HTMLFormElement>,
    tableId: string,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate(
      `/api/v1/owner/tables/${tableId}`,
      "PATCH",
      { label: String(form.get("label") ?? "") },
      "Table label updated.",
    );
  }

  async function copyMenuLink(token: string) {
    const link = `${window.location.origin}/menu/${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Menu link copied.");
      setError("");
    } catch {
      setError("Could not copy the link. Open it and copy it from the address bar.");
    }
  }

  const tables = data?.tables ?? [];
  const outlets = data?.outlets ?? [];

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-header-border bg-header-background px-5 py-5 text-header-foreground">
          <div>
            <Link
              href="/console/owner"
              className="text-sm font-semibold tracking-wide hover:text-accent"
            >
              CAFE OPS
            </Link>
            <p className="mt-1 text-xs text-muted">Table QR codes</p>
          </div>
          <nav className="flex gap-2">
            <Link
              href="/console/owner/menu"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Menu
            </Link>
            <Link
              href="/console/owner"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Workspace
            </Link>
          </nav>
        </header>

        <section className="py-10">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Guest ordering setup
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Tables and QR codes
          </h1>
          <p className="mt-2 max-w-2xl leading-7 text-muted">
            Create a table link for each dining table. Guests who scan its QR
            code will see the menu associated with that table and outlet.
          </p>
        </section>

        {error && (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mb-5 rounded-lg border border-border bg-accent-subtle px-4 py-3 text-sm"
          >
            {notice}
          </p>
        )}

        {loading && !data ? (
          <p className="py-10 text-muted">Loading tables...</p>
        ) : data ? (
          <>
            <section className="mb-7 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
              <div>
                <label
                  htmlFor="table-outlet"
                  className="block text-sm font-medium text-muted"
                >
                  Outlet
                </label>
                {outlets.length > 0 ? (
                  <select
                    id="table-outlet"
                    value={selectedOutletId}
                    onChange={(event) => {
                      setQrTableId("");
                      void loadTables(event.target.value);
                    }}
                    className="mt-2 min-w-64 rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {outlets.map((outlet) => (
                      <option key={outlet.id} value={outlet.id}>
                        {outlet.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-2 text-sm text-muted">
                    No outlets are assigned to your account.
                  </p>
                )}
              </div>
              <p className="text-sm text-muted">
                Signed in as <span className="capitalize">{data.role}</span>
                {saving ? " · Saving..." : ""}
              </p>
            </section>

            {outlets.length > 0 && (
              <section className="mb-7 rounded-2xl border border-border bg-surface p-5">
                <h2 className="text-lg font-semibold">Add a table</h2>
                <form
                  className="mt-4 flex flex-wrap items-end gap-3"
                  onSubmit={handleCreateTable}
                >
                  <label className="text-sm text-muted">
                    Table label
                    <input
                      name="label"
                      required
                      maxLength={40}
                      placeholder="e.g. Table 1"
                      className="mt-1 block w-64 rounded-lg border border-border bg-background px-3 py-2.5 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    Create table
                  </button>
                </form>
                <p className="mt-3 text-xs leading-5 text-muted">
                  Table labels must be unique within the selected outlet.
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">Tables</h2>
                  <p className="mt-1 text-sm text-muted">
                    Rotating a QR code immediately invalidates the previously
                    printed code.
                  </p>
                </div>
                <p className="text-sm text-muted">{tables.length} tables</p>
              </div>

              {tables.length === 0 ? (
                <p className="py-8 text-sm text-muted">
                  No tables have been created for this outlet.
                </p>
              ) : (
                <ul className="mt-5 space-y-3">
                  {tables.map((table) => {
                    const isShowingQr = qrTableId === table.id;
                    const menuPath = `/menu/${encodeURIComponent(table.qrToken)}`;
                    const menuUrl =
                      typeof window === "undefined"
                        ? ""
                        : `${window.location.origin}${menuPath}`;

                    return (
                      <li
                        key={table.id}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <form
                            className="flex flex-wrap items-center gap-2"
                            onSubmit={(event) =>
                              handleRenameTable(event, table.id)
                            }
                          >
                            <input
                              name="label"
                              defaultValue={table.label}
                              required
                              maxLength={40}
                              aria-label={`${table.label} label`}
                              className="w-48 rounded-lg border border-border bg-background px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                            />
                            <button
                              type="submit"
                              disabled={saving}
                              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                            >
                              Save
                            </button>
                            {!table.active && (
                              <span className="rounded-full bg-accent-subtle px-2.5 py-1 text-xs text-muted">
                                Archived
                              </span>
                            )}
                          </form>

                          <div className="flex flex-wrap gap-2">
                            {table.active && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQrTableId(isShowingQr ? "" : table.id)
                                  }
                                  className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background"
                                >
                                  {isShowingQr ? "Hide QR" : "Show QR"}
                                </button>
                                <Link
                                  href={menuPath}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background"
                                >
                                  Open menu
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => void copyMenuLink(table.qrToken)}
                                  className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background"
                                >
                                  Copy link
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                void mutate(
                                  `/api/v1/owner/tables/${table.id}`,
                                  table.active ? "DELETE" : "PATCH",
                                  table.active ? undefined : { active: true },
                                  table.active
                                    ? "Table archived."
                                    : "Table restored.",
                                )
                              }
                              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                            >
                              {table.active ? "Archive" : "Restore"}
                            </button>
                            {table.active && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Rotate the QR code for ${table.label}? The old code will stop working.`,
                                    )
                                  ) {
                                    void mutate(
                                      `/api/v1/owner/tables/${table.id}/rotate`,
                                      "POST",
                                      undefined,
                                      "QR code rotated. Reprint the new code.",
                                    );
                                  }
                                }}
                                className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                              >
                                Rotate QR
                              </button>
                            )}
                          </div>
                        </div>

                        {isShowingQr && table.active && menuUrl && (
                          <div className="print-qr-card mt-5 flex flex-wrap items-center gap-5 border-t border-border pt-5">
                            <div className="rounded-xl bg-white p-3">
                              <QRCodeSVG
                                value={menuUrl}
                                size={192}
                                level="M"
                                title={`Menu QR code for ${table.label}`}
                              />
                            </div>
                            <div className="max-w-xl">
                              <p className="font-medium">
                                {table.label} menu link
                              </p>
                              <p className="mt-2 break-all text-sm text-muted">
                                {menuUrl}
                              </p>
                              <button
                                type="button"
                                onClick={() => window.print()}
                                className="mt-3 rounded-lg border border-border px-3 py-2 text-sm hover:bg-background"
                              >
                                Print QR code
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : (
          <div className="rounded-2xl border border-border bg-surface p-6">
            <p className="text-muted">
              Table management is unavailable until your console session is
              restored.
            </p>
            <Link
              href="/console/login"
              className="mt-4 inline-block rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
            >
              Sign in to console
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
