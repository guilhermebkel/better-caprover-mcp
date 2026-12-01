import { describe, expect, it } from "vitest";
import type { CaproverNetDataSeries } from "@/Protocols/CaproverClientProtocol.ts";
import { NetDataMetricUtil } from "@/Utils/NetDataMetricUtil.ts";

const buildSeries = (
  dimensionToValues: Record<string, number[]>,
  timestampsSec: number[] = [],
): CaproverNetDataSeries => ({ dimensionToValues, timestampsSec });

const AT_100_SECONDS = "1970-01-01T00:01:40.000Z";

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

  it("keeps one point per bucket of the first chart when the charts have different bucket times, as on a long window", () => {
    const metrics = NetDataMetricUtil.buildMetrics(10_080, {
      cpu: buildSeries({ user: [3, 2, 1] }, [3200, 1600, 0]),
      ram: buildSeries({ used: [30, 20, 10], free: [70, 80, 90] }, [3100, 1500, 0]),
      load: buildSeries({ load1: [0.3, 0.2] }, [3000, 1000]),
    }, true);

    expect(metrics.series).toStrictEqual([
      { at: "1970-01-01T00:00:00.000Z", cpuPercent: 1, ramUsedPercent: 10 },
      { at: "1970-01-01T00:26:40.000Z", cpuPercent: 2, ramUsedPercent: 20, loadAverage1m: 0.2 },
      { at: "1970-01-01T00:53:20.000Z", cpuPercent: 3, ramUsedPercent: 30, loadAverage1m: 0.3 },
    ]);
  });

  it("leaves a value out when no bucket of that chart is within half a bucket of the point", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [2, 1] }, [200, 100]),
      network: buildSeries({ received: [9], sent: [-9] }, [300]),
    }, true);

    expect(metrics.series).toStrictEqual([
      { at: AT_100_SECONDS, cpuPercent: 1 },
      { at: "1970-01-01T00:03:20.000Z", cpuPercent: 2 },
    ]);
  });

  it("uses the next chart as the time grid when the CPU chart has no point", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [] }),
      ram: buildSeries({ used: [10], free: [90] }, [100]),
    }, true);

    expect(metrics.series).toStrictEqual([{ at: AT_100_SECONDS, ramUsedPercent: 10 }]);
  });

  it("takes the bucket of another chart that is within half a bucket, even when the times differ", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: buildSeries({ user: [2, 1] }, [200, 100]),
      network: buildSeries({ received: [9], sent: [-8] }, [160]),
    }, true);

    expect(metrics.series).toStrictEqual([
      { at: AT_100_SECONDS, cpuPercent: 1 },
      { at: "1970-01-01T00:03:20.000Z", cpuPercent: 2, networkInKilobitsPerSec: 9, networkOutKilobitsPerSec: 8 },
    ]);
  });
});
