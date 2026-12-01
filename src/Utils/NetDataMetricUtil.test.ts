import { describe, expect, it } from "vitest";
import type { CaproverNetDataSeries } from "@/Protocols/CaproverClientProtocol.ts";
import { NetDataMetricUtil } from "@/Utils/NetDataMetricUtil.ts";

const buildSeries = (
  dimensionToValues: Record<string, number[]>,
  timestampsSec: number[] = [],
): CaproverNetDataSeries => ({ dimensionToValues, timestampsSec });

describe("NetDataMetricUtil.buildMetrics()", () => {
  it("adds the dimensions of the CPU chart per bucket, then averages them and takes the highest bucket", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, { cpu: buildSeries({ user: [1, 2], system: [3, 4] }) }, false);

    expect(metrics.cpuAveragePercent).toBe(5);
    expect(metrics.cpuPeakPercent).toBe(6);
  });

  it("works out memory as used over the sum of the dimensions in each bucket", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      ram: buildSeries({ used: [50, 100], free: [50, 100], cached: [0, 0], buffers: [0, 0] }),
    }, false);

    expect(metrics.ramUsedAveragePercent).toBe(50);
    expect(metrics.ramUsedPeakPercent).toBe(50);
    expect(metrics.ramTotalMib).toBe(150);
  });

  it("reads a bucket with no memory at all as 0 percent", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, { ram: buildSeries({ used: [0], free: [0] }) }, false);

    expect(metrics.ramUsedAveragePercent).toBe(0);
  });

  it("returns disk and network as positive numbers even though NetData sends the outgoing side negative", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      io: buildSeries({ in: [10, 20], out: [-30, -50] }),
      network: buildSeries({ received: [100], sent: [-40] }),
    }, false);

    expect(metrics.diskReadKibPerSec).toBe(15);
    expect(metrics.diskWriteKibPerSec).toBe(40);
    expect(metrics.networkInKilobitsPerSec).toBe(100);
    expect(metrics.networkOutKilobitsPerSec).toBe(40);
  });

  it("rounds to two decimals", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      load: buildSeries({ load1: [0.126], load5: [0.124], load15: [1] }),
    }, false);

    expect([metrics.loadAverage1m, metrics.loadAverage5m, metrics.loadAverage15m]).toStrictEqual([0.13, 0.12, 1]);
  });

  it("names a chart that has no point yet, as NetData right after it starts, and leaves its numbers out", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [1] }),
      load: buildSeries({ load1: [], load5: [], load15: [] }),
    }, false);

    expect(metrics.loadAverage1m).toBeUndefined();
    expect(metrics.missingMetrics).toContain("load");
  });

  it("names each missing chart and leaves its numbers out", () => {
    const metrics = NetDataMetricUtil.buildMetrics(7, { cpu: buildSeries({ user: [1] }) }, false);

    expect(metrics).toStrictEqual({
      windowMinutes: 7,
      cpuAveragePercent: 1,
      cpuPeakPercent: 1,
      missingMetrics: ["ram", "load", "disk", "network"],
    });
  });

  it("leaves the series out when it was not asked for", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, { cpu: buildSeries({ user: [1] }, [1796145610]) }, false);

    expect(metrics).not.toHaveProperty("series");
  });

  it("builds the series oldest first, with the time in ISO UTC and the values worked out per point", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [4, 1], system: [2, 1] }, [1796145620, 1796145610]),
      ram: buildSeries({ used: [25, 50], free: [75, 50] }, [1796145620, 1796145610]),
      io: buildSeries({ in: [0, 10], out: [-5, -20] }, [1796145620, 1796145610]),
    }, true);

    expect(metrics.series).toStrictEqual([
      { at: "2026-12-01T17:20:10.000Z", cpuPercent: 2, ramUsedPercent: 50, diskReadKibPerSec: 10, diskWriteKibPerSec: 20 },
      { at: "2026-12-01T17:20:20.000Z", cpuPercent: 6, ramUsedPercent: 25, diskReadKibPerSec: 0, diskWriteKibPerSec: 5 },
    ]);
  });

  it("joins charts by time, so a point has only the numbers that chart had at that time", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [1, 2] }, [1796145620, 1796145610]),
      network: buildSeries({ received: [30], sent: [-3] }, [1796145620]),
    }, true);

    expect(metrics.series).toStrictEqual([
      { at: "2026-12-01T17:20:10.000Z", cpuPercent: 2 },
      { at: "2026-12-01T17:20:20.000Z", cpuPercent: 1, networkInKilobitsPerSec: 30, networkOutKilobitsPerSec: 3 },
    ]);
  });

  it("returns an empty series when NetData had no point in the range", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {}, true);

    expect(metrics.series).toStrictEqual([]);
    expect(metrics.missingMetrics).toStrictEqual(["cpu", "ram", "load", "disk", "network"]);
  });
});
