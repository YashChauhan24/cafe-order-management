import "server-only";

import { createHash } from "node:crypto";
import { Types } from "mongoose";

import { hashAuthValue } from "@/lib/auth/tokens";
import { DiningTable } from "@/lib/models/dining-table";
import { MenuCategory } from "@/lib/models/menu-category";
import { MenuItem } from "@/lib/models/menu-item";
import { Order, type OrderRecord } from "@/lib/models/order";
import { Outlet } from "@/lib/models/outlet";
import { OutletItemState } from "@/lib/models/outlet-item-state";
import { Tenant } from "@/lib/models/tenant";
import { connectToDatabase } from "@/lib/mongodb";
import { withOutletScope, withTenantScope } from "@/lib/repositories/tenant-scope";
import type { OrderCreateInput } from "@/lib/validation/order";

import { publishOrderChanged } from "./live-updates";
import {
  buildOrderLine,
  OrderPricingError,
  type MenuItemForOrder,
  type OrderTaxMode,
} from "./pricing";

export class OrderPlacementError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "OrderPlacementError";
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === 11000;
}

function getTrackingToken(
  tenantId: Types.ObjectId,
  outletId: Types.ObjectId,
  idempotencyKey: string,
) {
  return hashAuthValue(
    "guest-order-tracking",
    `${tenantId.toString()}:${outletId.toString()}:${idempotencyKey}`,
  );
}

function getTradingDate(timezone: string, date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = new Map(parts.map(({ type, value }) => [type, value]));
  const year = values.get("year");
  const month = values.get("month");
  const day = values.get("day");
  if (!year || !month || !day) {
    throw new Error("Could not calculate the outlet trading date");
  }
  return `${year}-${month}-${day}`;
}

function getOrderTotals(
  lines: Array<{
    lineSubtotalMinor: number;
    taxMinor: number;
    totalMinor: number;
  }>,
) {
  const sumField = (
    field: "lineSubtotalMinor" | "taxMinor" | "totalMinor",
  ) => {
    let total = 0;
    for (const line of lines) {
      if (line[field] > Number.MAX_SAFE_INTEGER - total) {
        throw new OrderPlacementError(400, "The order total is too large.");
      }
      total += line[field];
    }
    return total;
  };

  return {
    subtotalMinor: sumField("lineSubtotalMinor"),
    taxMinor: sumField("taxMinor"),
    totalMinor: sumField("totalMinor"),
  };
}

function getReply(order: {
  _id: Types.ObjectId;
  status: OrderRecord["status"];
  currency: string;
  totalMinor: number;
  trackingToken: string;
}) {
  return {
    orderId: order._id.toString(),
    trackingToken: order.trackingToken,
    status: order.status,
    currency: order.currency,
    totalMinor: order.totalMinor,
  };
}

export async function placeGuestOrder(
  input: OrderCreateInput,
  idempotencyKey: string,
) {
  await connectToDatabase();

  const table = await DiningTable.findOne({
    qrToken: input.qrToken,
    active: true,
  })
    .select("tenantId outletId label")
    .lean()
    .exec();
  if (!table) {
    throw new OrderPlacementError(404, "This table QR code is no longer active.");
  }

  const [tenant, outlet] = await Promise.all([
    Tenant.findOne({ _id: table.tenantId, status: "active" })
      .select("_id")
      .lean()
      .exec(),
    Outlet.findOne(
      withTenantScope(
        { tenantId: table.tenantId },
        { _id: table.outletId },
      ),
    )
      .select("name timezone currency orderingPaused settings.payAtCounter settings.tax.mode")
      .lean()
      .exec(),
  ]);
  if (!tenant || !outlet) {
    throw new OrderPlacementError(404, "This cafe is unavailable.");
  }

  const requestHash = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  const orderScope = {
    tenantId: table.tenantId,
    outletId: table.outletId,
    idempotencyKey,
  };
  const trackingToken = getTrackingToken(
    table.tenantId,
    table.outletId,
    idempotencyKey,
  );

  const findExistingOrder = () =>
    Order.findOne(orderScope)
      .select("_id status currency totalMinor")
      .select("+requestHash")
      .lean()
      .exec();
  const existingOrder = await findExistingOrder();
  if (existingOrder) {
    if (existingOrder.requestHash !== requestHash) {
      throw new OrderPlacementError(
        409,
        "This order request was already used with different items.",
      );
    }
    await publishOrderChanged({
      tenantId: table.tenantId.toString(),
      outletId: table.outletId.toString(),
      orderId: existingOrder._id.toString(),
    });
    return {
      created: false,
      data: getReply({ ...existingOrder, trackingToken }),
    };
  }

  if (outlet.orderingPaused) {
    throw new OrderPlacementError(409, "Ordering is currently paused.");
  }
  if (outlet.settings?.payAtCounter === false) {
    throw new OrderPlacementError(
      409,
      "Pay-at-counter ordering is not available at this outlet.",
    );
  }

  const activeCategories = await MenuCategory.find(
    withTenantScope({ tenantId: table.tenantId }, { active: true }),
  )
    .select("_id")
    .lean()
    .exec();
  const categoryIds = activeCategories.map(({ _id }) => _id);
  const requestedItemIds = [
    ...new Set(input.items.map(({ itemId }) => itemId)),
  ].map((itemId) => new Types.ObjectId(itemId));
  const menuItems = await MenuItem.find(
    withTenantScope(
      { tenantId: table.tenantId },
      {
        _id: { $in: requestedItemIds },
        categoryId: { $in: categoryIds },
        active: true,
      },
    ),
  )
    .select(
      "name basePriceMinor taxRateBp variants modifierGroups",
    )
    .lean()
    .exec();
  if (menuItems.length !== requestedItemIds.length) {
    throw new OrderPlacementError(
      409,
      "One or more menu items are no longer available.",
    );
  }

  const states = await OutletItemState.find(
    withOutletScope(
      { tenantId: table.tenantId, outletId: table.outletId },
      { itemId: { $in: requestedItemIds } },
    ),
  )
    .select("itemId available unavailableOptionIds priceOverrideMinor")
    .lean()
    .exec();
  const statesByItemId = new Map(
    states.map((state) => [state.itemId.toString(), state]),
  );
  const itemsById = new Map(
    menuItems.map((item) => [item._id.toString(), item]),
  );
  const rawTaxMode = outlet.settings?.tax?.mode ?? "none";
  if (
    rawTaxMode !== "none" &&
    rawTaxMode !== "inclusive" &&
    rawTaxMode !== "exclusive"
  ) {
    throw new Error("The outlet has an invalid tax mode");
  }
  const taxMode: OrderTaxMode = rawTaxMode;

  let orderItems: ReturnType<typeof buildOrderLine>[];
  try {
    orderItems = input.items.map((line) => {
      const item = itemsById.get(line.itemId);
      if (!item) {
        throw new OrderPlacementError(
          409,
          "One or more menu items are no longer available.",
        );
      }

      const menuItem: MenuItemForOrder = {
        _id: item._id,
        name: item.name,
        basePriceMinor: item.basePriceMinor,
        taxRateBp: item.taxRateBp,
        variants: item.variants ?? [],
        modifierGroups: item.modifierGroups ?? [],
      };
      return buildOrderLine(
        menuItem,
        statesByItemId.get(line.itemId),
        line,
        taxMode,
      );
    });
  } catch (error) {
    if (error instanceof OrderPricingError) {
      throw new OrderPlacementError(error.status, error.message);
    }
    throw error;
  }

  const totals = getOrderTotals(orderItems);
  const now = new Date();
  const record = {
    tenantId: table.tenantId,
    outletId: table.outletId,
    tableId: table._id,
    tableLabel: table.label,
    currency: outlet.currency,
    tradingDate: getTradingDate(outlet.timezone, now),
    items: orderItems,
    ...totals,
    status: "placed" as const,
    statusHistory: [
      {
        status: "placed" as const,
        actorType: "guest" as const,
        actorId: null,
        at: now,
      },
    ],
    paymentMethod: "pay_at_counter" as const,
    paymentStatus: "unpaid" as const,
    idempotencyKey,
    requestHash,
    trackingTokenHash: hashAuthValue(
      "guest-order-tracking-verifier",
      trackingToken,
    ),
  };

  try {
    const order = new Order(record);
    await order.save();
    await publishOrderChanged({
      tenantId: table.tenantId.toString(),
      outletId: table.outletId.toString(),
      orderId: order._id.toString(),
    });
    return {
      created: true,
      data: getReply({ ...order.toObject(), trackingToken }),
    };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const concurrentOrder = await findExistingOrder();
    if (!concurrentOrder) {
      throw error;
    }
    if (concurrentOrder.requestHash !== requestHash) {
      throw new OrderPlacementError(
        409,
        "This order request was already used with different items.",
      );
    }
    await publishOrderChanged({
      tenantId: table.tenantId.toString(),
      outletId: table.outletId.toString(),
      orderId: concurrentOrder._id.toString(),
    });
    return {
      created: false,
      data: getReply({ ...concurrentOrder, trackingToken }),
    };
  }
}
