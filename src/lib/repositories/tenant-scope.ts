import type { Types } from "mongoose";

export type TenantScope = {
  tenantId: Types.ObjectId;
};

export type OutletScope = TenantScope & {
  outletId: Types.ObjectId;
};

export function withTenantScope<TFilter extends object>(
  scope: TenantScope,
  filter: TFilter,
) {
  return { ...filter, tenantId: scope.tenantId };
}

export function withOutletScope<TFilter extends object>(
  scope: OutletScope,
  filter: TFilter,
) {
  return {
    ...filter,
    tenantId: scope.tenantId,
    outletId: scope.outletId,
  };
}
