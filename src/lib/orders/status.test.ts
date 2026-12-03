import { describe, expect, it } from "vitest";

import {
  getAllowedPreviousStatuses,
  ORDER_STATUS_TRANSITIONS,
} from "./status";

describe("order status transitions", () => {
  it("allows only the next operational step or cancellation", () => {
    expect(ORDER_STATUS_TRANSITIONS.placed).toEqual(["accepted", "cancelled"]);
    expect(ORDER_STATUS_TRANSITIONS.accepted).toEqual([
      "preparing",
      "cancelled",
    ]);
    expect(ORDER_STATUS_TRANSITIONS.preparing).toEqual(["ready", "cancelled"]);
    expect(ORDER_STATUS_TRANSITIONS.ready).toEqual(["served"]);
  });

  it("does not allow terminal statuses to move again", () => {
    expect(ORDER_STATUS_TRANSITIONS.served).toEqual([]);
    expect(ORDER_STATUS_TRANSITIONS.cancelled).toEqual([]);
  });

  it("provides the prior statuses for atomic updates", () => {
    expect(getAllowedPreviousStatuses("cancelled")).toEqual([
      "placed",
      "accepted",
      "preparing",
    ]);
    expect(getAllowedPreviousStatuses("preparing")).toEqual(["accepted"]);
  });
});
