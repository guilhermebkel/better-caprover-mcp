import type { CaproverNetDataSeries, CaproverServerMetrics } from "@/Protocols/CaproverClientProtocol.ts";
import type { NetDataMetricName, NetDataMetricSeries } from "@/Protocols/NetDataMetricProtocol.ts";

const PERCENT = 100;
const ROUNDING_FACTOR = 100;
const ALL_METRICS: readonly NetDataMetricName[] = ["cpu", "ram", "load", "disk", "network"];

export class NetDataMetricUtil {
  static buildMetrics(windowMinutes: number, series: NetDataMetricSeries): CaproverServerMetrics {
    const cpu = NetDataMetricUtil.readBuckets(series.cpu, undefined);
    const ramUsed = NetDataMetricUtil.readRamUsedPercent(series.ram);
    const ramTotal = NetDataMetricUtil.readBuckets(series.ram, undefined);
    const { load, io, network } = series;
    return {
      windowMinutes,
      ...NetDataMetricUtil.pick("cpuAveragePercent", NetDataMetricUtil.getAverage(cpu)),
      ...NetDataMetricUtil.pick("cpuPeakPercent", NetDataMetricUtil.findPeak(cpu)),
      ...NetDataMetricUtil.pick("ramUsedAveragePercent", NetDataMetricUtil.getAverage(ramUsed)),
      ...NetDataMetricUtil.pick("ramUsedPeakPercent", NetDataMetricUtil.findPeak(ramUsed)),
      ...NetDataMetricUtil.pick("ramTotalMib", NetDataMetricUtil.getAverage(ramTotal)),
      ...NetDataMetricUtil.pick("loadAverage1m", NetDataMetricUtil.readAverage(load, "load1")),
      ...NetDataMetricUtil.pick("loadAverage5m", NetDataMetricUtil.readAverage(load, "load5")),
      ...NetDataMetricUtil.pick("loadAverage15m", NetDataMetricUtil.readAverage(load, "load15")),
      ...NetDataMetricUtil.pick("diskReadKibPerSec", NetDataMetricUtil.readMagnitude(io, "in")),
      ...NetDataMetricUtil.pick("diskWriteKibPerSec", NetDataMetricUtil.readMagnitude(io, "out")),
      ...NetDataMetricUtil.pick("networkInKilobitsPerSec", NetDataMetricUtil.readMagnitude(network, "received")),
      ...NetDataMetricUtil.pick("networkOutKilobitsPerSec", NetDataMetricUtil.readMagnitude(network, "sent")),
      missingMetrics: NetDataMetricUtil.listMissing(series),
    };
  }

  private static listMissing(series: NetDataMetricSeries): string[] {
    const metricToSeries: Record<NetDataMetricName, CaproverNetDataSeries | undefined> = {
      cpu: series.cpu,
      ram: series.ram,
      load: series.load,
      disk: series.io,
      network: series.network,
    };
    const hasNoPoint = (metric: NetDataMetricName): boolean => {
      const buckets = NetDataMetricUtil.readBuckets(metricToSeries[metric], undefined);
      return buckets.length === 0;
    };
    return ALL_METRICS.filter((metric) => hasNoPoint(metric));
  }

  private static pick<Key extends keyof CaproverServerMetrics>(
    key: Key,
    value: number | undefined,
  ): Partial<Record<Key, number>> {
    const rounded = value === undefined ? undefined : Math.round(value * ROUNDING_FACTOR) / ROUNDING_FACTOR;
    return rounded === undefined ? {} : { [key]: rounded } as Partial<Record<Key, number>>;
  }

  private static readBuckets(series: CaproverNetDataSeries | undefined, dimensions: string[] | undefined): number[] {
    if (series === undefined) {
      return [];
    }
    const names = dimensions ?? Object.keys(series.dimensionToValues);
    const columns = names.map((name) => series.dimensionToValues[name] ?? []);
    const bucketCount = Math.max(0, ...columns.map((column) => column.length));
    const addBucket = (index: number): number => columns.reduce((sum, column) => sum + (column[index] ?? 0), 0);
    return Array.from({ length: bucketCount }, (_, index) => addBucket(index));
  }

  private static readRamUsedPercent(series: CaproverNetDataSeries | undefined): number[] {
    const used = NetDataMetricUtil.readBuckets(series, ["used"]);
    const total = NetDataMetricUtil.readBuckets(series, undefined);
    return used.map((bucketUsed, index) => {
      const bucketTotal = total[index] ?? 0;
      return bucketTotal === 0 ? 0 : (bucketUsed / bucketTotal) * PERCENT;
    });
  }

  private static readAverage(series: CaproverNetDataSeries | undefined, dimension: string): number | undefined {
    return NetDataMetricUtil.getAverage(NetDataMetricUtil.readBuckets(series, [dimension]));
  }

  private static readMagnitude(series: CaproverNetDataSeries | undefined, dimension: string): number | undefined {
    const buckets = NetDataMetricUtil.readBuckets(series, [dimension]).map((bucket) => Math.abs(bucket));
    return NetDataMetricUtil.getAverage(buckets);
  }

  private static getAverage(values: number[]): number | undefined {
    return values.length === 0 ? undefined : values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private static findPeak(values: number[]): number | undefined {
    return values.length === 0 ? undefined : Math.max(...values);
  }
}
