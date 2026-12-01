import { describe, expect, it } from "vitest";
import { NetDataMetricUtil } from "@/Utils/NetDataMetricUtil.ts";

describe("NetDataMetricUtil.buildMetrics()", () => {
  it("adds the dimensions of the CPU chart per bucket, then averages them and takes the highest bucket", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: { dimensionToValues: { user: [1, 2], system: [3, 4] } },
    });

    expect(metrics.cpuAveragePercent).toBe(5);
    expect(metrics.cpuPeakPercent).toBe(6);
  });

  it("works out memory as used over the sum of the dimensions in each bucket", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      ram: { dimensionToValues: { used: [50, 100], free: [50, 100], cached: [0, 0], buffers: [0, 0] } },
    });

    expect(metrics.ramUsedAveragePercent).toBe(50);
    expect(metrics.ramUsedPeakPercent).toBe(50);
    expect(metrics.ramTotalMib).toBe(150);
  });

  it("reads a bucket with no memory at all as 0 percent", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      ram: { dimensionToValues: { used: [0], free: [0] } },
    });

    expect(metrics.ramUsedAveragePercent).toBe(0);
  });

  it("returns disk and network as positive numbers even though NetData sends the outgoing side negative", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      io: { dimensionToValues: { in: [10, 20], out: [-30, -50] } },
      network: { dimensionToValues: { received: [100], sent: [-40] } },
    });

    expect(metrics.diskReadKibPerSec).toBe(15);
    expect(metrics.diskWriteKibPerSec).toBe(40);
    expect(metrics.networkInKilobitsPerSec).toBe(100);
    expect(metrics.networkOutKilobitsPerSec).toBe(40);
  });

  it("rounds to two decimals", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      load: { dimensionToValues: { load1: [0.126], load5: [0.124], load15: [1] } },
    });

    expect([metrics.loadAverage1m, metrics.loadAverage5m, metrics.loadAverage15m]).toStrictEqual([0.13, 0.12, 1]);
  });

  it("names a chart that has no point yet, as NetData right after it starts, and leaves its numbers out", () => {
    const metrics = NetDataMetricUtil.buildMetrics(5, {
      cpu: { dimensionToValues: { user: [1] } },
      load: { dimensionToValues: { load1: [], load5: [], load15: [] } },
    });

    expect(metrics.loadAverage1m).toBeUndefined();
    expect(metrics.missingMetrics).toContain("load");
  });

  it("names each missing chart and leaves its numbers out", () => {
    const metrics = NetDataMetricUtil.buildMetrics(7, { cpu: { dimensionToValues: { user: [1] } } });

    expect(metrics).toStrictEqual({
      windowMinutes: 7,
      cpuAveragePercent: 1,
      cpuPeakPercent: 1,
      missingMetrics: ["ram", "load", "disk", "network"],
    });
  });
});
