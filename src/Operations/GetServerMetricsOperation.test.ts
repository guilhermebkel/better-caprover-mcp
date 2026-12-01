import { describe, expect, it } from "vitest";
import { GetServerMetricsOperation } from "@/Operations/GetServerMetricsOperation.ts";
import { FakeCaproverClientAdapter } from "@/Testing/FakeCaproverClientAdapter.ts";

type OperationBundle = {
  operation: GetServerMetricsOperation;
  fake: FakeCaproverClientAdapter;
};

const buildOperation = (): OperationBundle => {
  const fake = new FakeCaproverClientAdapter([]);
  return { operation: new GetServerMetricsOperation(fake), fake };
};

describe("GetServerMetricsOperation.execute()", () => {
  it("looks back 5 minutes when no window is given", async () => {
    const { operation, fake } = buildOperation();

    const result = await operation.execute({});

    expect(fake.calls).toStrictEqual(["getServerMetrics:5"]);
    expect(result.data.windowMinutes).toBe(5);
  });

  it("passes the window that was asked for", async () => {
    const { operation, fake } = buildOperation();

    await operation.execute({ minutes: 30 });

    expect(fake.calls).toStrictEqual(["getServerMetrics:30"]);
  });

  it("says CPU and memory in the summary", async () => {
    const { operation } = buildOperation();

    const result = await operation.execute({ minutes: 15 });

    expect(result.summary).toBe("Server over the last 15 minutes: CPU 12.3%, memory 54.8%.");
  });
});
