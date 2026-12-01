import { describe, expect, it } from "vitest";
import type { CaproverNetDataAlert } from "@/Protocols/CaproverClientProtocol.ts";
import { ListNetDataAlertsOperation } from "@/Operations/ListNetDataAlertsOperation.ts";
import { FakeCaproverClientAdapter } from "@/Testing/FakeCaproverClientAdapter.ts";

type OperationBundle = {
  operation: ListNetDataAlertsOperation;
  fake: FakeCaproverClientAdapter;
};

const buildOperation = (): OperationBundle => {
  const fake = new FakeCaproverClientAdapter([]);
  return { operation: new ListNetDataAlertsOperation(fake), fake };
};

describe("ListNetDataAlertsOperation.execute()", () => {
  it("asks only for the raised alerts when no state is given, worst first", async () => {
    const { operation, fake } = buildOperation();

    const result = await operation.execute({});

    expect(fake.calls).toStrictEqual(["listNetDataAlerts:raised"]);
    expect((result.data.alerts as CaproverNetDataAlert[]).map((alert) => alert.alertName)).toStrictEqual([
      "ram_in_use",
      "system_clock_sync_state",
    ]);
  });

  it("puts the clear alerts before the ones NetData has not initialized when it is asked for all of them", async () => {
    const { operation, fake } = buildOperation();

    const result = await operation.execute({ state: "all" });

    expect(fake.calls).toStrictEqual(["listNetDataAlerts:all"]);
    expect((result.data.alerts as CaproverNetDataAlert[]).map((alert) => alert.status)).toStrictEqual([
      "critical",
      "warning",
      "clear",
      "unknown",
    ]);
  });

  it("keeps only the alerts that match the filter and the fields that were asked for", async () => {
    const { operation } = buildOperation();

    const result = await operation.execute({ state: "all", filter: "utilization", fields: ["alertName", "status"] });

    expect(result.data.alerts).toStrictEqual([{ alertName: "ram_in_use", status: "critical" }]);
    expect(result.data.total).toBe(1);
  });

  it("marks the list as cut and says how to get the rest when the limit is lower than the matches", async () => {
    const { operation } = buildOperation();

    const result = await operation.execute({ state: "all", limit: 1 });

    expect(result.data.isTruncated).toBe(true);
    expect(result.data.total).toBe(4);
    expect(result.summary).toBe("4 alerts match; showing 1. 3 more match. Raise `limit` (at most 200) or narrow `filter`.");
  });
});
