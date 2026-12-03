"use client";

import { useEffect, useState } from "react";

import {
  orderTrackingResponseSchema,
  type OrderTrackingResponse,
} from "@/lib/validation/order";

const statusLabels: Record<OrderTrackingResponse["status"], string> = {
  placed: "Order received",
  accepted: "Accepted by cafe",
  preparing: "Being prepared",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
};

function formatPrice(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

export default function OrderTracking({
  orderId,
  token,
}: {
  orderId: string;
  token: string;
}) {
  const [order, setOrder] = useState<OrderTrackingResponse | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    let eventSource: EventSource | undefined;

    function stopUpdates() {
      if (interval) {
        clearInterval(interval);
      }
      eventSource?.close();
    }

    async function loadOrder() {
      try {
        const response = await fetch(
          `/api/public/orders/${encodeURIComponent(
            orderId,
          )}/track?token=${encodeURIComponent(token)}`,
          { cache: "no-store" },
        );
        if (response.status === 404) {
          if (active) {
            setNotFound(true);
          }
          stopUpdates();
          return;
        }
        if (!response.ok) {
          throw new Error("Order status could not be loaded.");
        }

        const parsed = orderTrackingResponseSchema.safeParse(
          await response.json(),
        );
        if (!parsed.success) {
          throw new Error("The order status returned invalid data.");
        }
        if (active) {
          setOrder(parsed.data);
          setError("");
        }
        if (
          parsed.data.status === "served" ||
          parsed.data.status === "cancelled"
        ) {
          stopUpdates();
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Order status could not be loaded.",
          );
        }
      }
    }

    if (token) {
      eventSource = new EventSource(
        `/api/public/orders/${encodeURIComponent(
          orderId,
        )}/events?token=${encodeURIComponent(token)}`,
      );
      eventSource.onopen = () => {
        void loadOrder();
      };
      eventSource.onmessage = () => {
        void loadOrder();
      };
      const onFocus = () => {
        void loadOrder();
      };
      window.addEventListener("focus", onFocus);
      void loadOrder();
      interval = setInterval(() => {
        void loadOrder();
      }, 15000);
      return () => {
        active = false;
        window.removeEventListener("focus", onFocus);
        stopUpdates();
      };
    }

    return () => {
      active = false;
      stopUpdates();
    };
  }, [orderId, token]);

  if (!token || notFound) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5 text-foreground">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-7 text-center">
          <h1 className="text-2xl font-semibold">Order link unavailable</h1>
          <p className="mt-3 leading-6 text-muted">
            This tracking link is invalid or has expired. Use the link from
            your order confirmation.
          </p>
        </div>
      </main>
    );
  }

  if (error && !order) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5 text-foreground">
        <p role="alert" className="max-w-md text-center text-muted">
          {error}
        </p>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="min-h-screen bg-background px-5 py-10 text-foreground">
        <div className="mx-auto max-w-2xl text-muted">
          Loading order tracking...
        </div>
      </main>
    );
  }

  const finalStatus = order.status === "served" || order.status === "cancelled";

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <header className="rounded-2xl border border-header-border bg-header-background p-6 text-header-foreground sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {order.tableLabel} · Pay at counter
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            {statusLabels[order.status]}
          </h1>
          <p className="mt-2 text-sm text-muted">
            Order {order.orderId.slice(-6).toUpperCase()}
          </p>
        </header>

        {error && (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error} We will keep trying to refresh your order.
          </p>
        )}

        <section className="mt-6 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Order status</h2>
          <ol className="mt-4 space-y-4">
            {order.statusHistory.map((entry, index) => (
              <li key={`${entry.status}-${entry.at}`} className="flex gap-3">
                <span
                  className={`mt-1 h-3 w-3 shrink-0 rounded-full ${
                    index === order.statusHistory.length - 1
                      ? "bg-accent"
                      : "bg-success"
                  }`}
                />
                <div>
                  <p className="text-sm font-medium">
                    {statusLabels[entry.status]}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {new Date(entry.at).toLocaleTimeString()}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {!finalStatus && (
            <p className="mt-5 border-t border-border pt-4 text-xs text-muted">
              Status updates live; automatic refresh covers connection drops.
            </p>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Items</h2>
          <ul className="mt-3 divide-y divide-border">
            {order.items.map((item, index) => (
              <li
                key={`${item.name}-${index}`}
                className="flex justify-between gap-4 py-3"
              >
                <div>
                  <p className="font-medium">
                    {item.quantity} × {item.name}
                    {item.selectedVariant ? ` · ${item.selectedVariant.name}` : ""}
                  </p>
                  {item.modifiers.length > 0 && (
                    <p className="mt-1 text-xs text-muted">
                      {item.modifiers
                        .map(
                          (modifier) =>
                            `${modifier.groupName}: ${modifier.name}`,
                        )
                        .join(", ")}
                    </p>
                  )}
                </div>
                <p className="shrink-0 text-sm">
                  {formatPrice(item.totalMinor, order.currency)}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatPrice(order.subtotalMinor, order.currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Tax</dt>
              <dd>{formatPrice(order.taxMinor, order.currency)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 font-semibold">
              <dt>Total</dt>
              <dd>{formatPrice(order.totalMinor, order.currency)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            Payment status: {order.paymentStatus}. Pay at the counter when the
            cafe team requests payment.
          </p>
        </section>
      </div>
    </main>
  );
}
