"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  ORDER_STATUS_TRANSITIONS,
  type OrderStatus,
} from "@/lib/orders/status";
import {
  staffOrderQueueResponseSchema,
  staffOrderStatusUpdateResponseSchema,
  type StaffOrderQueueResponse,
} from "@/lib/validation/staff-order";

const statusLabels: Record<OrderStatus, string> = {
  placed: "New",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
};

const actionLabels: Record<OrderStatus, string> = {
  placed: "Place order",
  accepted: "Accept order",
  preparing: "Start preparing",
  ready: "Mark ready",
  served: "Mark served",
  cancelled: "Cancel order",
};

function formatPrice(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function responseError(body: unknown, fallback: string): string {
  return typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
    ? body.error
    : fallback;
}

export default function OrderQueue() {
  const [data, setData] = useState<StaffOrderQueueResponse | null>(null);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState("");
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    try {
      const query = selectedOutletId
        ? `?outletId=${encodeURIComponent(selectedOutletId)}`
        : "";
      const response = await fetch(`/api/v1/staff/orders${query}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(
          responseError(body, "The order queue could not be loaded."),
        );
      }

      const parsed = staffOrderQueueResponseSchema.safeParse(
        await response.json(),
      );
      if (!parsed.success) {
        throw new Error("The server returned invalid order data.");
      }
      setData(parsed.data);
      setError("");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "The order queue could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedOutletId]);

  useEffect(() => {
    const query = selectedOutletId
      ? `?outletId=${encodeURIComponent(selectedOutletId)}`
      : "";
    const eventSource = new EventSource(
      `/api/v1/staff/orders/stream${query}`,
    );
    eventSource.onopen = () => {
      void loadOrders();
    };
    eventSource.onmessage = () => {
      void loadOrders();
    };
    const onFocus = () => {
      void loadOrders();
    };
    window.addEventListener("focus", onFocus);
    void Promise.resolve().then(loadOrders);
    const interval = setInterval(() => {
      void loadOrders();
    }, 15000);

    return () => {
      eventSource.close();
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [loadOrders, selectedOutletId]);

  async function updateOrder(orderId: string, status: OrderStatus) {
    setUpdatingOrderId(orderId);
    setError("");

    try {
      const response = await fetch(
        `/api/v1/staff/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          responseError(body, "The order status could not be updated."),
        );
      }

      const parsed = staffOrderStatusUpdateResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new Error("The server returned an invalid status update.");
      }
      await loadOrders();
    } catch (updateError) {
      const message =
        updateError instanceof Error
          ? updateError.message
          : "The order status could not be updated.";
      await loadOrders();
      setError(message);
    } finally {
      setUpdatingOrderId("");
    }
  }

  return (
    <main className="min-h-screen bg-background px-5 py-8 text-foreground sm:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-header-border bg-header-background px-5 py-5 text-header-foreground">
          <div>
            <p className="text-sm font-semibold tracking-wide">CAFE OPS</p>
            <h1 className="mt-1 text-2xl font-semibold">Order queue</h1>
          </div>
          <Link
            href="/console/owner"
            className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface"
          >
            Back to workspace
          </Link>
        </header>

        <section className="py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
                Live service
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">
                Active orders
              </h2>
              <p className="mt-2 text-sm text-muted">
                Orders update live, with automatic refresh as a fallback.
              </p>
            </div>

            {data && data.outlets.length > 1 && (
              <label className="grid gap-2 text-sm font-medium">
                Cafe location
                <select
                  className="min-w-52 rounded-lg border border-border bg-surface px-3 py-2.5"
                  onChange={(event) => setSelectedOutletId(event.target.value)}
                  value={selectedOutletId}
                >
                  <option value="">All assigned locations</option>
                  {data.outlets.map((outlet) => (
                    <option key={outlet.id} value={outlet.id}>
                      {outlet.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-5 rounded-lg border border-danger/30 bg-surface p-4 text-sm text-danger"
            >
              {error}
            </p>
          )}

          {loading && !data ? (
            <p className="py-12 text-center text-muted">
              Loading active orders...
            </p>
          ) : !data || data.orders.length === 0 ? (
            <div className="mt-7 rounded-2xl border border-border bg-surface px-5 py-12 text-center">
              <h3 className="text-lg font-semibold">No active orders</h3>
              <p className="mt-2 text-sm text-muted">
                New QR orders will appear here as soon as guests place them.
              </p>
            </div>
          ) : (
            <ul className="mt-7 grid gap-4 lg:grid-cols-2">
              {data.orders.map((order) => (
                <li
                  key={order.id}
                  className="rounded-2xl border border-border bg-surface p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-accent">
                        {order.outletName}
                      </p>
                      <h3 className="mt-1 text-xl font-semibold">
                        Table {order.tableLabel}
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        Order {order.id.slice(-6).toUpperCase()} ·{" "}
                        {formatTime(order.createdAt)}
                      </p>
                    </div>
                    <span className="rounded-full border border-border px-3 py-1 text-sm font-semibold">
                      {statusLabels[order.status]}
                    </span>
                  </div>

                  <ul className="mt-4 divide-y divide-border border-y border-border">
                    {order.items.map((item, index) => (
                      <li
                        key={`${item.name}-${index}`}
                        className="py-3 text-sm"
                      >
                        <p className="font-medium">
                          {item.quantity} × {item.name}
                          {item.selectedVariant
                            ? ` · ${item.selectedVariant}`
                            : ""}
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
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <p className="font-semibold">
                      {formatPrice(order.totalMinor, order.currency)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ORDER_STATUS_TRANSITIONS[order.status].map(
                        (nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            void updateOrder(order.id, nextStatus)
                          }
                          className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${
                            nextStatus === "cancelled"
                              ? "border border-danger/40 text-danger hover:bg-danger/10"
                              : "bg-primary text-primary-foreground hover:opacity-90"
                          }`}
                        >
                          {actionLabels[nextStatus]}
                        </button>
                        ),
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
