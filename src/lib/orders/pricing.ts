import type { MenuItemRecord } from "@/lib/models/menu-item";
import type { OrderItemInput } from "@/lib/validation/order";

export type OrderTaxMode = "none" | "inclusive" | "exclusive";

export type MenuItemForOrder = Pick<
  MenuItemRecord,
  | "name"
  | "basePriceMinor"
  | "taxRateBp"
  | "variants"
  | "modifierGroups"
> & {
  _id: { toString(): string };
};

export type OutletItemStateForOrder = {
  available: boolean;
  unavailableOptionIds?: string[];
  priceOverrideMinor?: number | null;
};

export class OrderPricingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "OrderPricingError";
  }
}

function sumSafeIntegers(values: number[]): number {
  let total = 0;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value > Number.MAX_SAFE_INTEGER - total) {
      throw new OrderPricingError(400, "The selected order price is too large.");
    }
    total += value;
  }
  return total;
}

function calculateTaxMinor(
  amountMinor: number,
  taxRateBp: number,
  divisor: number,
): number {
  const whole = Math.floor(amountMinor / divisor);
  const remainder = amountMinor % divisor;
  const taxMinor =
    whole * taxRateBp + Math.round((remainder * taxRateBp) / divisor);
  if (!Number.isSafeInteger(taxMinor)) {
    throw new OrderPricingError(400, "The selected order price is too large.");
  }
  return taxMinor;
}

export function calculateLineAmounts(
  unitPriceMinor: number,
  quantity: number,
  taxRateBp: number,
  taxMode: OrderTaxMode,
) {
  const gross = unitPriceMinor * quantity;
  if (!Number.isSafeInteger(gross)) {
    throw new OrderPricingError(400, "The selected order price is too large.");
  }

  if (taxMode === "none" || taxRateBp === 0) {
    return {
      lineSubtotalMinor: gross,
      taxMinor: 0,
      totalMinor: gross,
    };
  }

  const divisor = taxMode === "inclusive" ? 10000 + taxRateBp : 10000;
  const taxMinor = calculateTaxMinor(gross, taxRateBp, divisor);
  const totalMinor = taxMode === "inclusive" ? gross : gross + taxMinor;
  if (!Number.isSafeInteger(totalMinor)) {
    throw new OrderPricingError(400, "The selected order price is too large.");
  }

  return {
    lineSubtotalMinor: taxMode === "inclusive" ? gross - taxMinor : gross,
    taxMinor,
    totalMinor,
  };
}

export function buildOrderLine(
  item: MenuItemForOrder,
  state: OutletItemStateForOrder | undefined,
  input: OrderItemInput,
  taxMode: OrderTaxMode,
) {
  if (state?.available === false) {
    throw new OrderPricingError(409, `${item.name} is currently unavailable.`);
  }

  const variants = item.variants ?? [];
  let selectedVariant: { id: string; name: string } | null = null;
  let variantPriceMinor: number | null = null;
  if (variants.length > 0) {
    const variant = variants.find(({ id }) => id === input.variantId);
    if (!variant) {
      throw new OrderPricingError(
        400,
        `Choose an available option for ${item.name}.`,
      );
    }
    selectedVariant = { id: variant.id, name: variant.name };
    variantPriceMinor = variant.priceMinor;
  } else if (input.variantId) {
    throw new OrderPricingError(400, `Invalid option for ${item.name}.`);
  }

  const groups = item.modifierGroups ?? [];
  const selections = new Map(
    input.modifierSelections.map(({ groupId, optionIds }) => [
      groupId,
      optionIds,
    ]),
  );
  if (selections.size !== input.modifierSelections.length) {
    throw new OrderPricingError(400, `Invalid selections for ${item.name}.`);
  }
  if (input.modifierSelections.some(({ groupId }) =>
    groups.every((group) => group.id !== groupId),
  )) {
    throw new OrderPricingError(400, `Invalid selections for ${item.name}.`);
  }

  const modifiers: Array<{
    groupId: string;
    groupName: string;
    optionId: string;
    name: string;
    priceMinor: number;
  }> = [];
  for (const group of groups) {
    const optionIds = selections.get(group.id) ?? [];
    if (
      new Set(optionIds).size !== optionIds.length ||
      optionIds.length < group.min ||
      optionIds.length > group.max
    ) {
      throw new OrderPricingError(
        400,
        `Choose ${group.name} options for ${item.name}.`,
      );
    }

    for (const optionId of optionIds) {
      const option = group.options.find(({ id }) => id === optionId);
      if (!option) {
        throw new OrderPricingError(400, `Invalid selection for ${group.name}.`);
      }
      if (state?.unavailableOptionIds?.includes(optionId)) {
        throw new OrderPricingError(
          409,
          `${option.name} is currently unavailable.`,
        );
      }
      modifiers.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        name: option.name,
        priceMinor: option.priceMinor,
      });
    }
  }

  const basePriceMinor =
    variantPriceMinor ?? state?.priceOverrideMinor ?? item.basePriceMinor;
  const unitPriceMinor = sumSafeIntegers([
    basePriceMinor,
    ...modifiers.map(({ priceMinor }) => priceMinor),
  ]);
  const amounts = calculateLineAmounts(
    unitPriceMinor,
    input.quantity,
    item.taxRateBp,
    taxMode,
  );

  return {
    menuItemId: item._id,
    name: item.name,
    quantity: input.quantity,
    unitPriceMinor,
    ...amounts,
    taxRateBp: item.taxRateBp,
    selectedVariant,
    modifiers,
  };
}
