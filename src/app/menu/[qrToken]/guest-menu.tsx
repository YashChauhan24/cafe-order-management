"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import {
  orderCreateResponseSchema,
  orderCreateSchema,
  type OrderCreateInput,
  type OrderItemInput,
} from "@/lib/validation/order";
import {
  publicMenuResponseSchema,
  type PublicMenuData,
} from "@/lib/validation/public-menu";

type PublicMenuItem = PublicMenuData["categories"][number]["items"][number];
type PendingOrder = {
  idempotencyKey: string;
  body: OrderCreateInput;
};
type PlacedOrder = ReturnType<typeof orderCreateResponseSchema.parse>;

function formatPrice(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

function cartLineKey(line: OrderItemInput): string {
  const selections = [...line.modifierSelections]
    .map(
      ({ groupId, optionIds }) =>
        `${groupId}=${[...optionIds].sort().join(",")}`,
    )
    .sort()
    .join("|");
  return `${line.itemId}:${line.variantId ?? ""}:${selections}`;
}

function getCartLinePrice(item: PublicMenuItem, line: OrderItemInput): number {
  const variant = item.variants.find(({ id }) => id === line.variantId);
  const basePrice = variant?.priceMinor ?? item.priceMinor;
  const addOnPrice = line.modifierSelections.reduce((total, selection) => {
    const group = item.modifierGroups.find(
      ({ id }) => id === selection.groupId,
    );
    return (
      total +
      (group?.options ?? [])
        .filter((option) => selection.optionIds.includes(option.id))
        .reduce((sum, option) => sum + option.priceMinor, 0)
    );
  }, 0);
  return basePrice + addOnPrice;
}

function MenuItemCard({
  item,
  currency,
  disabled,
  onAdd,
}: {
  item: PublicMenuItem;
  currency: string;
  disabled: boolean;
  onAdd: (line: OrderItemInput) => void;
}) {
  const [variantId, setVariantId] = useState(item.variants[0]?.id ?? "");
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string[]>
  >({});
  const [selectionError, setSelectionError] = useState("");

  const modifierSelections = item.modifierGroups.map((group) => ({
    groupId: group.id,
    optionIds: selectedOptions[group.id] ?? [],
  }));
  const chosenVariant = item.variants.find(
    (variant) => variant.id === variantId,
  );
  const modifierPrice = modifierSelections.reduce((total, selection) => {
    const group = item.modifierGroups.find(
      ({ id }) => id === selection.groupId,
    );
    return (
      total +
      (group?.options ?? [])
        .filter((option) => selection.optionIds.includes(option.id))
        .reduce((sum, option) => sum + option.priceMinor, 0)
    );
  }, 0);
  const displayPrice =
    (chosenVariant?.priceMinor ?? item.priceMinor) + modifierPrice;

  function addToOrder() {
    const missingGroup = item.modifierGroups.find((group) => {
      const count = selectedOptions[group.id]?.length ?? 0;
      return count < group.min || count > group.max;
    });
    if (missingGroup) {
      setSelectionError(`Choose ${missingGroup.name} options to continue.`);
      return;
    }

    setSelectionError("");
    onAdd({
      itemId: item.id,
      quantity: 1,
      ...(item.variants.length > 0 ? { variantId } : {}),
      modifierSelections,
    });
  }

  return (
    <article
      className={`rounded-2xl border border-border bg-surface p-4 sm:p-5 ${
        item.available ? "" : "opacity-70"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{item.name}</h3>
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                item.isVeg ? "bg-success" : "bg-danger"
              }`}
              aria-label={item.isVeg ? "Vegetarian" : "Non-vegetarian"}
              title={item.isVeg ? "Vegetarian" : "Non-vegetarian"}
            />
          </div>
          {item.description && (
            <p className="mt-1 text-sm leading-6 text-muted">
              {item.description}
            </p>
          )}
        </div>
        <p className="shrink-0 text-sm font-semibold">
          {formatPrice(displayPrice, currency)}
        </p>
      </div>

      {item.variants.length > 0 && (
        <label className="mt-4 block text-sm text-muted">
          Choose an option
          <select
            value={variantId}
            onChange={(event) => setVariantId(event.target.value)}
            disabled={disabled || !item.available}
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {item.variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.name} · {formatPrice(variant.priceMinor, currency)}
              </option>
            ))}
          </select>
        </label>
      )}

      {item.modifierGroups.map((group) => (
        <fieldset key={group.id} className="mt-4">
          <legend className="text-sm font-medium">
            {group.name}
            <span className="ml-1 text-xs font-normal text-muted">
              {group.min > 0 ? `(choose ${group.min} or more)` : "(optional)"}
              {group.max > 1 ? ` · up to ${group.max}` : ""}
            </span>
          </legend>
          {group.max === 1 ? (
            <select
              value={selectedOptions[group.id]?.[0] ?? ""}
              onChange={(event) =>
                setSelectedOptions((current) => ({
                  ...current,
                  [group.id]: event.target.value
                    ? [event.target.value]
                    : [],
                }))
              }
              disabled={disabled || !item.available}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              {group.min === 0 && <option value="">No selection</option>}
              {group.options.map((option) => (
                <option
                  key={option.id}
                  value={option.id}
                  disabled={item.unavailableOptionIds.includes(option.id)}
                >
                  {option.name}
                  {option.priceMinor > 0
                    ? ` (+${formatPrice(option.priceMinor, currency)})`
                    : ""}
                  {item.unavailableOptionIds.includes(option.id)
                    ? " · unavailable"
                    : ""}
                </option>
              ))}
            </select>
          ) : (
            <ul className="mt-2 space-y-2">
              {group.options.map((option) => {
                const checked =
                  selectedOptions[group.id]?.includes(option.id) ?? false;
                const unavailable = item.unavailableOptionIds.includes(
                  option.id,
                );
                const atLimit =
                  (selectedOptions[group.id]?.length ?? 0) >= group.max;

                return (
                  <li key={option.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          disabled ||
                          !item.available ||
                          unavailable ||
                          (!checked && atLimit)
                        }
                        onChange={(event) =>
                          setSelectedOptions((current) => {
                            const selected = current[group.id] ?? [];
                            const optionIds = event.target.checked
                              ? [...selected, option.id]
                              : selected.filter((id) => id !== option.id);
                            return { ...current, [group.id]: optionIds };
                          })
                        }
                      />
                      {option.name}
                      {option.priceMinor > 0
                        ? ` (+${formatPrice(option.priceMinor, currency)})`
                        : ""}
                      {unavailable ? " · unavailable" : ""}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      ))}

      {selectionError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {selectionError}
        </p>
      )}
      {!item.available ? (
        <p className="mt-4 text-sm font-medium text-accent">
          Currently unavailable
        </p>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={addToOrder}
          className="mt-4 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
        >
          Add to order
        </button>
      )}
    </article>
  );
}

export default function GuestMenu({ qrToken }: { qrToken: string }) {
  const [menu, setMenu] = useState<PublicMenuData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [cart, setCart] = useState<OrderItemInput[]>([]);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);

  useEffect(() => {
    let active = true;

    void fetch(`/api/public/menu/${encodeURIComponent(qrToken)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 404) {
          if (active) {
            setNotFound(true);
          }
          return null;
        }
        if (!response.ok) {
          throw new Error("The cafe menu could not be loaded.");
        }

        const parsed = publicMenuResponseSchema.safeParse(
          await response.json(),
        );
        if (!parsed.success) {
          throw new Error("The cafe menu returned invalid data.");
        }
        return parsed.data;
      })
      .then((result) => {
        if (active && result) {
          setMenu(result);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "The cafe menu could not be loaded.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [qrToken]);

  function addToCart(line: OrderItemInput) {
    setOrderError("");
    const lineKey = cartLineKey(line);
    const existing = cart.find((entry) => cartLineKey(entry) === lineKey);
    if (existing?.quantity === 20) {
      setOrderError("You can add up to 20 of the same item.");
      return;
    }
    if (!existing && cart.length >= 30) {
      setOrderError("Your order can contain up to 30 different selections.");
      return;
    }
    setCart((current) =>
      existing
        ? current.map((entry) =>
            cartLineKey(entry) === lineKey
              ? { ...entry, quantity: entry.quantity + 1 }
              : entry,
          )
        : [...current, line],
    );
  }

  function updateCartQuantity(lineKey: string, quantity: number) {
    setCart((current) =>
      quantity < 1
        ? current.filter((entry) => cartLineKey(entry) !== lineKey)
        : current.map((entry) =>
            cartLineKey(entry) === lineKey ? { ...entry, quantity } : entry,
          ),
    );
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOrderError("");

    const parsedBody = orderCreateSchema.safeParse({
      qrToken,
      items: cart,
    });
    if (!parsedBody.success) {
      setOrderError("Review your order details and try again.");
      return;
    }

    const attempt =
      pendingOrder ??
      ({
        idempotencyKey: globalThis.crypto.randomUUID(),
        body: parsedBody.data,
      } satisfies PendingOrder);
    setPendingOrder(attempt);
    setPlacingOrder(true);

    try {
      const response = await fetch("/api/public/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": attempt.idempotencyKey,
        },
        body: JSON.stringify(attempt.body),
      });
      const responseBody: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof responseBody === "object" &&
          responseBody !== null &&
          "error" in responseBody &&
          typeof responseBody.error === "string"
            ? responseBody.error
            : "Your order could not be placed.";
        setOrderError(message);
        if (response.status < 500 && response.status !== 429) {
          setPendingOrder(null);
        }
        return;
      }

      const parsed = orderCreateResponseSchema.safeParse(responseBody);
      if (!parsed.success) {
        throw new Error("The order confirmation returned invalid data.");
      }

      setPlacedOrder(parsed.data);
      setCart([]);
      setPendingOrder(null);
    } catch (placementError) {
      setOrderError(
        placementError instanceof Error
          ? placementError.message
          : "Your order could not be placed. Retry the same order.",
      );
    } finally {
      setPlacingOrder(false);
    }
  }

  if (notFound) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5 text-foreground">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-7 text-center">
          <h1 className="text-2xl font-semibold">This menu link is unavailable</h1>
          <p className="mt-3 leading-6 text-muted">
            The QR code may have been replaced or disabled. Please ask cafe
            staff for an active table code.
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5 text-foreground">
        <p role="alert" className="max-w-md text-center text-muted">
          {error}
        </p>
      </main>
    );
  }

  if (!menu) {
    return (
      <main className="min-h-screen bg-background px-5 py-10 text-foreground">
        <div className="mx-auto max-w-3xl text-muted">Loading cafe menu...</div>
      </main>
    );
  }

  const items = menu.categories.flatMap((category) => category.items);
  const availableItems = items.filter((item) => item.available).length;
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const cartTotalMinor = cart.reduce((total, line) => {
    const item = itemsById.get(line.itemId);
    return item
      ? total + getCartLinePrice(item, line) * line.quantity
      : total;
  }, 0);
  const menuUnavailable =
    menu.outlet.orderingPaused || !menu.outlet.payAtCounter;
  const cartLocked = placingOrder || pendingOrder !== null;

  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="rounded-2xl border border-header-border bg-header-background p-6 text-header-foreground sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {menu.outlet.name} · {menu.table.label}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {menu.tenant.name}
          </h1>
          {menu.tenant.theme.tagline && (
            <p className="mt-3 text-muted">{menu.tenant.theme.tagline}</p>
          )}
        </header>

        {menu.outlet.orderingPaused && (
          <p className="mt-5 rounded-xl border border-border bg-accent-subtle px-4 py-3 text-sm">
            Online ordering is currently paused. Please ask our team for help.
          </p>
        )}
        {!menu.outlet.payAtCounter && !menu.outlet.orderingPaused && (
          <p className="mt-5 rounded-xl border border-border bg-accent-subtle px-4 py-3 text-sm">
            Pay-at-counter ordering is not available. Please ask our team for
            help.
          </p>
        )}

        <p className="mt-6 text-sm text-muted">
          {availableItems} of {items.length} items currently available
        </p>

        <nav
          aria-label="Menu categories"
          className="mt-4 flex gap-2 overflow-x-auto pb-2"
        >
          {menu.categories.map((category) => (
            <a
              key={category.id}
              href={`#category-${category.id}`}
              className="shrink-0 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent"
            >
              {category.name}
            </a>
          ))}
        </nav>

        <div className="mt-6 space-y-8">
          {menu.categories.map((category) => (
            <section
              id={`category-${category.id}`}
              key={category.id}
              aria-labelledby={`category-title-${category.id}`}
            >
              <h2
                id={`category-title-${category.id}`}
                className="border-b border-border pb-3 text-xl font-semibold"
              >
                {category.name}
              </h2>
              {category.items.length === 0 ? (
                <p className="py-4 text-sm text-muted">
                  No items in this category yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {category.items.map((item) => (
                    <li key={item.id}>
                      <MenuItemCard
                        item={item}
                        currency={menu.outlet.currency}
                        disabled={menuUnavailable || cartLocked}
                        onAdd={addToCart}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {placedOrder ? (
          <section className="mt-10 rounded-2xl border border-border bg-surface p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Order placed
            </p>
            <h2 className="mt-2 text-2xl font-semibold">
              Thank you. Your order is with the cafe.
            </h2>
            <p className="mt-2 text-sm text-muted">
              Pay at the counter when the team asks you to.
            </p>
            <p className="mt-4 font-semibold">
              Total: {formatPrice(placedOrder.totalMinor, placedOrder.currency)}
            </p>
            <Link
              href={`/order/${placedOrder.orderId}/track?token=${encodeURIComponent(
                placedOrder.trackingToken,
              )}`}
              className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
            >
              Track this order
            </Link>
            <button
              type="button"
              onClick={() => setPlacedOrder(null)}
              className="ml-3 mt-5 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-background"
            >
              Place another order
            </button>
          </section>
        ) : (
          <section
            id="your-order"
            className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-6"
          >
            <h2 className="text-xl font-semibold">Your order</h2>
            {cart.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Add an item to start your order.
              </p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-border">
                  {cart.map((line) => {
                    const item = itemsById.get(line.itemId);
                    if (!item) {
                      return null;
                    }

                    const lineKey = cartLineKey(line);
                    const variant = item.variants.find(
                      ({ id }) => id === line.variantId,
                    );
                    const selectedOptions = line.modifierSelections.flatMap(
                      (selection) => {
                        const group = item.modifierGroups.find(
                          ({ id }) => id === selection.groupId,
                        );
                        return (group?.options ?? [])
                          .filter((option) =>
                            selection.optionIds.includes(option.id),
                          )
                          .map((option) => option.name);
                      },
                    );

                    return (
                      <li
                        key={lineKey}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-medium">
                            {item.name}
                            {variant ? ` · ${variant.name}` : ""}
                          </p>
                          {selectedOptions.length > 0 && (
                            <p className="mt-1 text-xs text-muted">
                              {selectedOptions.join(", ")}
                            </p>
                          )}
                          <p className="mt-1 text-sm text-muted">
                            {formatPrice(
                              getCartLinePrice(item, line) * line.quantity,
                              menu.outlet.currency,
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Remove one ${item.name}`}
                            disabled={cartLocked}
                            onClick={() =>
                              updateCartQuantity(lineKey, line.quantity - 1)
                            }
                            className="h-9 w-9 rounded-lg border border-border disabled:opacity-50"
                          >
                            −
                          </button>
                          <span className="min-w-6 text-center">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add one ${item.name}`}
                            disabled={cartLocked || line.quantity >= 20}
                            onClick={() =>
                              updateCartQuantity(lineKey, line.quantity + 1)
                            }
                            className="h-9 w-9 rounded-lg border border-border disabled:opacity-50"
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
                  <div>
                    <p className="font-semibold">
                      Subtotal: {formatPrice(cartTotalMinor, menu.outlet.currency)}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Final tax and total are confirmed by the cafe.
                    </p>
                  </div>
                  <form onSubmit={placeOrder}>
                    <button
                      type="submit"
                      disabled={menuUnavailable || placingOrder}
                      className="rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {placingOrder
                        ? "Placing order..."
                        : pendingOrder
                          ? "Retry order"
                          : "Place pay-at-counter order"}
                    </button>
                  </form>
                </div>
              </>
            )}
            {orderError && (
              <p role="alert" className="mt-4 text-sm text-danger">
                {orderError}
                {pendingOrder
                  ? " Retry the same order to avoid creating a duplicate."
                  : ""}
              </p>
            )}
          </section>
        )}

        <footer className="mt-8 pb-6 text-center text-xs text-muted">
          Ordering as a guest · No cafe ID or account required
        </footer>
      </div>
    </main>
  );
}
