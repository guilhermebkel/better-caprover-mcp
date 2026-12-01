import { describe, expect, it } from "vitest";
import { GetServerMetricsOperation } from "@/Operations/GetServerMetricsOperation.ts";
import { FakeCaproverClientAdapter } from "@/Testing/FakeCaproverClientAdapter.ts";

const RANGE_START = "2026-12-01T14:00:00Z";
const RANGE_END = "2026-12-01T15:00:00Z";

const buildCall = (request: object): string => `getServerMetrics:${JSON.stringify(request)}`;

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

    expect(fake.calls).toStrictEqual([buildCall({ range: { minutes: 5 } })]);
    expect(result.data.windowMinutes).toBe(5);
  });

  it("passes the window that was asked for", async () => {
    const { operation, fake } = buildOperation();

    await operation.execute({ minutes: 30 });

    expect(fake.calls).toStrictEqual([buildCall({ range: { minutes: 30 } })]);
  });

  it("passes a fixed range instead of the minutes", async () => {
    const { operation, fake } = buildOperation();

    const result = await operation.execute({ from: RANGE_START, to: RANGE_END });

    expect(fake.calls).toStrictEqual([buildCall({ range: { from: RANGE_START, to: RANGE_END } })]);
    expect(result.summary).toBe(`Server from ${RANGE_START} to ${RANGE_END}: CPU 12.3%, memory 54.8%.`);
  });

  it("asks for the series only when points are given, and says how many came back", async () => {
    const { operation, fake } = buildOperation();

    const result = await operation.execute({ minutes: 10, points: 3 });

    expect(fake.calls).toStrictEqual([buildCall({ range: { minutes: 10 }, points: 3 })]);
    expect(result.data.series).toHaveLength(3);
    expect(result.summary).toBe("Server over the last 10 minutes: CPU 12.3%, memory 54.8%. 3 points.");
  });

  it("returns no series when no points are given", async () => {
    const { operation } = buildOperation();

    const result = await operation.execute({ minutes: 10 });

    expect(result.data).not.toHaveProperty("series");
  });

  it("says CPU and memory in the summary", async () => {
    const { operation } = buildOperation();

    const result = await operation.execute({ minutes: 15 });

    expect(result.summary).toBe("Server over the last 15 minutes: CPU 12.3%, memory 54.8%.");
  });

  it.each([
    ["a window of 7 days", { minutes: 10_080 }, true],
    ["a window longer than 7 days", { minutes: 10_081 }, false],
    ["a range with both ends", { from: RANGE_START, to: "2026-12-01T15:00:00+00:00" }, true],
    ["a range with only the start", { from: RANGE_START }, false],
    ["a range with only the end", { to: RANGE_START }, false],
    ["minutes together with a range", { minutes: 5, from: RANGE_START, to: RANGE_END }, false],
    ["an end before the start", { from: RANGE_END, to: RANGE_START }, false],
    ["a range longer than 7 days", { from: "2026-11-20T00:00:00Z", to: "2026-12-01T00:00:00Z" }, false],
    ["a range of exactly 7 days", { from: "2026-11-24T00:00:00Z", to: "2026-12-01T00:00:00Z" }, true],
    ["a time that is not ISO 8601", { from: "yesterday", to: "now" }, false],
    ["2 points", { points: 2 }, true],
    ["1 point", { points: 1 }, false],
    ["61 points", { points: 61 }, false],
  ])("the input schema %s: accepted is %s", (_name, input, isAccepted) => {
    const { operation } = buildOperation();

    expect(operation.inputSchema.safeParse(input).success).toBe(isAccepted);
  });
});
