import type { OrderTrackingResponse } from "@/lib/validation/order";

export type OrderStatus = OrderTrackingResponse["status"];

export const ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  placed: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served"],
  served: [],
  cancelled: [],
};

const allowedPreviousStatuses: Record<OrderStatus, readonly OrderStatus[]> = {
  placed: [],
  accepted: ["placed"],
  preparing: ["accepted"],
  ready: ["preparing"],
  served: ["ready"],
  cancelled: ["placed", "accepted", "preparing"],
};

export function getAllowedPreviousStatuses(
  status: OrderStatus,
): OrderStatus[] {
  return [...allowedPreviousStatuses[status]];
}
