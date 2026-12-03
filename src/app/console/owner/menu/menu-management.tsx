"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
  ownerMenuResponseSchema,
  type OwnerMenuData,
} from "@/lib/validation/menu";

function priceToMinorUnits(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return null;
  }

  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

function formatPrice(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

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

export default function MenuManagement() {
  const [menu, setMenu] = useState<OwnerMenuData | null>(null);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadMenu = useCallback(async (outletId = "") => {
    setLoading(true);
    setError("");

    try {
      const query = outletId
        ? `?outletId=${encodeURIComponent(outletId)}`
        : "";
      const response = await fetch(`/api/v1/owner/menu${query}`);
      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your console session has expired. Sign in again to continue."
            : "Menu data could not be loaded.",
        );
      }

      const parsed = ownerMenuResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new Error("The server returned invalid menu data.");
      }

      setMenu(parsed.data);
      setSelectedOutletId(parsed.data.selectedOutletId ?? "");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Menu data could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    void fetch("/api/v1/owner/menu")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Your console session has expired. Sign in again to continue."
              : "Menu data could not be loaded.",
          );
        }

        const parsed = ownerMenuResponseSchema.safeParse(
          await response.json(),
        );
        if (!parsed.success) {
          throw new Error("The server returned invalid menu data.");
        }

        return parsed.data;
      })
      .then((data) => {
        if (active) {
          setMenu(data);
          setSelectedOutletId(data.selectedOutletId ?? "");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Menu data could not be loaded.",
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
      await loadMenu(selectedOutletId);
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

  function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate(
      "/api/v1/owner/menu/categories",
      "POST",
      { name: form.get("name"), sortOrder: Number(form.get("sortOrder") || 0) },
      "Category created.",
    );
    event.currentTarget.reset();
  }

  function handleUpdateCategory(
    event: FormEvent<HTMLFormElement>,
    categoryId: string,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void mutate(
      `/api/v1/owner/menu/categories/${categoryId}`,
      "PATCH",
      { name: form.get("name"), sortOrder: Number(form.get("sortOrder") || 0) },
      "Category updated.",
    );
  }

  function handleCreateItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOutletId) {
      setError("Create or assign an outlet before adding menu items.");
      return;
    }

    const form = new FormData(event.currentTarget);
    const basePriceMinor = priceToMinorUnits(String(form.get("price") ?? ""));
    if (basePriceMinor === null) {
      setError("Enter a valid price with up to two decimal places.");
      return;
    }

    void mutate(
      "/api/v1/owner/menu/items",
      "POST",
      {
        outletId: selectedOutletId,
        categoryId: form.get("categoryId"),
        name: form.get("name"),
        description: form.get("description"),
        isVeg: form.get("isVeg") === "on",
        station: form.get("station"),
        basePriceMinor,
        taxRateBp: Number(form.get("taxRateBp") || 0),
      },
      "Menu item created.",
    );
    event.currentTarget.reset();
  }

  function handleUpdateItem(
    event: FormEvent<HTMLFormElement>,
    itemId: string,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const basePriceMinor = priceToMinorUnits(String(form.get("price") ?? ""));
    if (basePriceMinor === null) {
      setError("Enter a valid price with up to two decimal places.");
      return;
    }

    void mutate(
      `/api/v1/owner/menu/items/${itemId}`,
      "PATCH",
      {
        categoryId: form.get("categoryId"),
        name: form.get("name"),
        description: form.get("description"),
        isVeg: form.get("isVeg") === "on",
        station: form.get("station"),
        basePriceMinor,
        taxRateBp: Number(form.get("taxRateBp") || 0),
      },
      "Menu item updated.",
    );
  }

  function handleOutletPrice(
    event: FormEvent<HTMLFormElement>,
    itemId: string,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = String(form.get("priceOverride") ?? "").trim();
    const priceOverrideMinor = input === "" ? null : priceToMinorUnits(input);
    if (input !== "" && priceOverrideMinor === null) {
      setError("Enter a valid outlet price with up to two decimal places.");
      return;
    }

    void mutate(
      `/api/v1/owner/menu/items/${itemId}/outlet-state`,
      "PATCH",
      { outletId: selectedOutletId, priceOverrideMinor },
      input === "" ? "Outlet price override cleared." : "Outlet price updated.",
    );
  }

  const selectedOutlet = menu?.outlets.find(
    (outlet) => outlet.id === selectedOutletId,
  );
  const activeCategories =
    menu?.categories.filter((category) => category.active) ?? [];
  const categoryNames = new Map(
    menu?.categories.map((category) => [category.id, category.name]) ?? [],
  );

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
            <p className="mt-1 text-xs text-muted">Menu management</p>
          </div>
          <nav className="flex gap-2">
            <Link
              href="/console/owner/tables"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Table QR codes
            </Link>
            <Link
              href="/console/owner"
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Back to workspace
            </Link>
          </nav>
        </header>

        <section className="py-10">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
            Catalog
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Manage your menu
          </h1>
          <p className="mt-2 max-w-2xl leading-7 text-muted">
            Organize categories and items, then control availability and
            outlet-specific prices.
          </p>
        </section>

        {error && (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-foreground"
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

        {loading && !menu ? (
          <p className="py-10 text-muted">Loading menu...</p>
        ) : menu ? (
          <>
            <section className="mb-7 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
              <div>
                <label
                  htmlFor="outlet"
                  className="block text-sm font-medium text-muted"
                >
                  Outlet
                </label>
                {menu.outlets.length > 0 ? (
                  <select
                    id="outlet"
                    value={selectedOutletId}
                    onChange={(event) => void loadMenu(event.target.value)}
                    className="mt-2 min-w-64 rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {menu.outlets.map((outlet) => (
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
                Signed in as <span className="capitalize">{menu.role}</span>
                {saving ? " · Saving..." : ""}
              </p>
            </section>

            {menu.role === "owner" ? (
              <div className="grid gap-7 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <section className="space-y-5">
                  <div className="rounded-2xl border border-border bg-surface p-5">
                    <h2 className="text-lg font-semibold">Add a category</h2>
                    <form
                      className="mt-4 space-y-3"
                      onSubmit={handleCreateCategory}
                    >
                      <input
                        name="name"
                        required
                        maxLength={80}
                        placeholder="e.g. Coffee"
                        aria-label="Category name"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      <input
                        name="sortOrder"
                        type="number"
                        step="1"
                        defaultValue="0"
                        aria-label="Category display order"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      />
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60"
                      >
                        Add category
                      </button>
                    </form>
                  </div>

                  <div className="rounded-2xl border border-border bg-surface p-5">
                    <h2 className="text-lg font-semibold">Categories</h2>
                    {menu.categories.length === 0 ? (
                      <p className="mt-3 text-sm text-muted">
                        No categories yet.
                      </p>
                    ) : (
                      <ul className="mt-4 space-y-3">
                        {menu.categories.map((category) => (
                          <li
                            key={category.id}
                            className="rounded-xl border border-border p-3"
                          >
                            <form
                              className="flex gap-2"
                              onSubmit={(event) =>
                                handleUpdateCategory(event, category.id)
                              }
                            >
                              <input
                                name="name"
                                defaultValue={category.name}
                                required
                                maxLength={80}
                                aria-label={`${category.name} category name`}
                                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              />
                              <input
                                name="sortOrder"
                                type="number"
                                step="1"
                                defaultValue={category.sortOrder}
                                aria-label={`${category.name} display order`}
                                className="w-20 rounded-lg border border-border bg-background px-2 py-2 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              />
                              <button
                                type="submit"
                                disabled={saving}
                                className="rounded-lg border border-border px-3 text-sm hover:bg-background disabled:opacity-60"
                              >
                                Save
                              </button>
                            </form>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                void mutate(
                                  `/api/v1/owner/menu/categories/${category.id}`,
                                  category.active ? "DELETE" : "PATCH",
                                  category.active ? undefined : { active: true },
                                  category.active
                                    ? "Category archived."
                                    : "Category restored.",
                                )
                              }
                              className="mt-2 text-sm text-accent hover:underline disabled:opacity-60"
                            >
                              {category.active ? "Archive category" : "Restore category"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                <section className="space-y-5">
                  <div className="rounded-2xl border border-border bg-surface p-5">
                    <h2 className="text-lg font-semibold">Add a menu item</h2>
                    {activeCategories.length === 0 ? (
                      <p className="mt-3 text-sm text-muted">
                        Create an active category before adding items.
                      </p>
                    ) : menu.outlets.length === 0 ? (
                      <p className="mt-3 text-sm text-muted">
                        Create an outlet before adding menu items.
                      </p>
                    ) : (
                      <form
                        className="mt-4 grid gap-3 sm:grid-cols-2"
                        onSubmit={handleCreateItem}
                      >
                        <input
                          name="name"
                          required
                          maxLength={120}
                          placeholder="Item name"
                          aria-label="Item name"
                          className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        />
                        <select
                          name="categoryId"
                          required
                          aria-label="Item category"
                          className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          {activeCategories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                        <input
                          name="price"
                          required
                          inputMode="decimal"
                          placeholder="Price (e.g. 3.50)"
                          aria-label="Base price"
                          className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        />
                        <select
                          name="station"
                          aria-label="Preparation station"
                          className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          <option value="bar">Bar</option>
                          <option value="kitchen">Kitchen</option>
                        </select>
                        <textarea
                          name="description"
                          maxLength={1000}
                          placeholder="Description (optional)"
                          aria-label="Item description"
                          className="min-h-20 rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:col-span-2"
                        />
                        <label className="flex items-center gap-2 text-sm">
                          <input name="isVeg" type="checkbox" defaultChecked />
                          Vegetarian
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          Tax rate (basis points)
                          <input
                            name="taxRateBp"
                            type="number"
                            min="0"
                            max="10000"
                            step="1"
                            defaultValue="0"
                            className="w-24 rounded-lg border border-border bg-background px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={saving}
                          className="w-fit rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2"
                        >
                          Add item
                        </button>
                      </form>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <p className="mb-6 rounded-xl border border-border bg-surface p-4 text-sm text-muted">
                Menu categories and item details are managed by an owner. You
                can update availability and outlet prices below.
              </p>
            )}

            <section className="mt-8 rounded-2xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">Menu items</h2>
                  <p className="mt-1 text-sm text-muted">
                    {selectedOutlet
                      ? `Availability and price changes apply to ${selectedOutlet.name}.`
                      : "Select an outlet to manage item availability."}
                  </p>
                </div>
                <p className="text-sm text-muted">{menu.items.length} items</p>
              </div>

              {menu.items.length === 0 ? (
                <p className="py-8 text-sm text-muted">
                  No menu items have been added.
                </p>
              ) : (
                <ul className="mt-5 space-y-4">
                  {menu.items.map((item) => {
                    const state = menu.outletStates[item.id] ?? {
                      available: true,
                      priceOverrideMinor: null,
                      unavailableOptionIds: [],
                    };
                    const effectivePrice =
                      state.priceOverrideMinor ?? item.basePriceMinor;

                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="font-semibold">{item.name}</p>
                            <p className="mt-1 text-sm text-muted">
                              {categoryNames.get(item.categoryId) ??
                                "Uncategorized"}
                              {" · "}
                              {item.station}
                              {" · "}
                              {item.isVeg ? "Vegetarian" : "Non-vegetarian"}
                            </p>
                            <p className="mt-1 text-sm">
                              Base {formatPrice(item.basePriceMinor, selectedOutlet?.currency ?? "INR")}
                              {" · "}
                              Outlet {formatPrice(effectivePrice, selectedOutlet?.currency ?? "INR")}
                            </p>
                            {!item.active && (
                              <span className="mt-2 inline-block rounded-full bg-accent-subtle px-2.5 py-1 text-xs text-muted">
                                Archived
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={saving || !selectedOutletId}
                              onClick={() =>
                                void mutate(
                                  `/api/v1/owner/menu/items/${item.id}/outlet-state`,
                                  "PATCH",
                                  {
                                    outletId: selectedOutletId,
                                    available: !state.available,
                                  },
                                  state.available
                                    ? "Item marked unavailable at this outlet."
                                    : "Item marked available at this outlet.",
                                )
                              }
                              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                            >
                              {state.available ? "Available" : "Unavailable"}
                            </button>
                            {menu.role === "owner" && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  void mutate(
                                    `/api/v1/owner/menu/items/${item.id}`,
                                    item.active ? "DELETE" : "PATCH",
                                    item.active ? undefined : { active: true },
                                    item.active
                                      ? "Menu item archived."
                                      : "Menu item restored.",
                                  )
                                }
                                className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                              >
                                {item.active ? "Archive item" : "Restore item"}
                              </button>
                            )}
                          </div>
                        </div>

                        {selectedOutletId && (
                          <form
                            className="mt-4 flex flex-wrap items-end gap-2"
                            onSubmit={(event) => handleOutletPrice(event, item.id)}
                          >
                            <label className="text-sm text-muted">
                              Outlet price override
                              <input
                                name="priceOverride"
                                inputMode="decimal"
                                defaultValue={
                                  state.priceOverrideMinor === null
                                    ? ""
                                    : (state.priceOverrideMinor / 100).toFixed(2)
                                }
                                placeholder="Use base price"
                                className="mt-1 block w-40 rounded-lg border border-border bg-background px-3 py-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={saving}
                              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-background disabled:opacity-60"
                            >
                              Save outlet price
                            </button>
                          </form>
                        )}

                        {menu.role === "owner" && (
                          <details className="mt-4 border-t border-border pt-3">
                            <summary className="cursor-pointer text-sm font-medium text-accent">
                              Edit item details
                            </summary>
                            <form
                              className="mt-4 grid gap-3 sm:grid-cols-2"
                              onSubmit={(event) =>
                                handleUpdateItem(event, item.id)
                              }
                            >
                              <input
                                name="name"
                                required
                                maxLength={120}
                                defaultValue={item.name}
                                aria-label={`${item.name} name`}
                                className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              />
                              <select
                                name="categoryId"
                                defaultValue={item.categoryId}
                                aria-label={`${item.name} category`}
                                className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              >
                                {menu.categories
                                  .filter(
                                    (category) =>
                                      category.active ||
                                      category.id === item.categoryId,
                                  )
                                  .map((category) => (
                                    <option
                                      key={category.id}
                                      value={category.id}
                                    >
                                      {category.name}
                                      {category.active ? "" : " (archived)"}
                                    </option>
                                  ))}
                              </select>
                              <input
                                name="price"
                                required
                                inputMode="decimal"
                                defaultValue={(item.basePriceMinor / 100).toFixed(2)}
                                aria-label={`${item.name} base price`}
                                className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              />
                              <select
                                name="station"
                                defaultValue={item.station}
                                aria-label={`${item.name} station`}
                                className="rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              >
                                <option value="bar">Bar</option>
                                <option value="kitchen">Kitchen</option>
                              </select>
                              <textarea
                                name="description"
                                maxLength={1000}
                                defaultValue={item.description}
                                aria-label={`${item.name} description`}
                                className="min-h-20 rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:col-span-2"
                              />
                              <label className="flex items-center gap-2 text-sm">
                                <input
                                  name="isVeg"
                                  type="checkbox"
                                  defaultChecked={item.isVeg}
                                />
                                Vegetarian
                              </label>
                              <label className="flex items-center gap-2 text-sm">
                                Tax rate (basis points)
                                <input
                                  name="taxRateBp"
                                  type="number"
                                  min="0"
                                  max="10000"
                                  step="1"
                                  defaultValue={item.taxRateBp}
                                  className="w-24 rounded-lg border border-border bg-background px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                                />
                              </label>
                              <button
                                type="submit"
                                disabled={saving}
                                className="w-fit rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60 sm:col-span-2"
                              >
                                Save item
                              </button>
                            </form>
                          </details>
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
              Menu management is unavailable until your console session is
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
