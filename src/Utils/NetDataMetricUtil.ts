import type {
  CaproverNetDataSeries,
  CaproverServerMetricPoint,
  CaproverServerMetrics,
} from "@/Protocols/CaproverClientProtocol.ts";
import type {
  MetricPointField,
  MetricReading,
  NetDataMetricName,
  NetDataMetricSeries,
} from "@/Protocols/NetDataMetricProtocol.ts";

const PERCENT = 100;
const ROUNDING_FACTOR = 100;
const MILLISECONDS_PER_SECOND = 1000;
const TOLERANCE_DIVISOR = 2;
const ALL_METRICS: readonly NetDataMetricName[] = ["cpu", "ram", "load", "disk", "network"];
const POINT_FIELDS: readonly MetricPointField[] = [
  "cpuPercent",
  "ramUsedPercent",
  "loadAverage1m",
  "diskReadKibPerSec",
  "diskWriteKibPerSec",
  "networkInKilobitsPerSec",
  "networkOutKilobitsPerSec",
];

export class NetDataMetricUtil {
  static buildMetrics(
    windowMinutes: number,
    series: NetDataMetricSeries,
    shouldIncludeSeries: boolean,
  ): CaproverServerMetrics {
    const cpu = NetDataMetricUtil.readBuckets(series.cpu, undefined);
    const ramUsed = NetDataMetricUtil.readRamUsedPercent(series.ram);
    const ramTotal = NetDataMetricUtil.readBuckets(series.ram, undefined);
    const { load, io, network } = series;
    const metrics: CaproverServerMetrics = {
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
    return shouldIncludeSeries ? { ...metrics, series: NetDataMetricUtil.buildPoints(series) } : metrics;
  }

  private static buildPoints(series: NetDataMetricSeries): CaproverServerMetricPoint[] {
    const { cpu, ram, load, io, network } = series;
    const fieldToReading: Record<MetricPointField, MetricReading> = {
      cpuPercent: { series: cpu, values: NetDataMetricUtil.readBuckets(cpu, undefined) },
      ramUsedPercent: { series: ram, values: NetDataMetricUtil.readRamUsedPercent(ram) },
      loadAverage1m: { series: load, values: NetDataMetricUtil.readBuckets(load, ["load1"]) },
      diskReadKibPerSec: { series: io, values: NetDataMetricUtil.readMagnitudes(io, "in") },
      diskWriteKibPerSec: { series: io, values: NetDataMetricUtil.readMagnitudes(io, "out") },
      networkInKilobitsPerSec: { series: network, values: NetDataMetricUtil.readMagnitudes(network, "received") },
      networkOutKilobitsPerSec: { series: network, values: NetDataMetricUtil.readMagnitudes(network, "sent") },
    };
    const gridTimes = NetDataMetricUtil.readGridTimes([cpu, ram, io, network, load]);
    const tolerance = NetDataMetricUtil.computeTolerance(gridTimes);
    return gridTimes.map((time) => {
      const fieldToValue: Partial<Record<MetricPointField, number>> = {};
      POINT_FIELDS.forEach((field) => {
        const value = NetDataMetricUtil.findNearest(fieldToReading[field], time, tolerance);
        if (value !== undefined) {
          fieldToValue[field] = NetDataMetricUtil.round(value);
        }
      });
      return { at: new Date(time * MILLISECONDS_PER_SECOND).toISOString(), ...fieldToValue };
    });
  }

  private static readGridTimes(candidates: (CaproverNetDataSeries | undefined)[]): number[] {
    // Why: on a long window NetData gives each chart its own bucket times (the CPU every 53 minutes, the memory every 51),
    // so joining the charts by exact time would split one slice into several points. The first chart with data is the grid.
    const grid = candidates.find((candidate) => candidate !== undefined && candidate.timestampsSec.length > 0);
    return grid === undefined ? [] : grid.timestampsSec.toSorted((first, second) => first - second);
  }

  private static computeTolerance(times: number[]): number {
    const gaps = times.slice(1).map((time, index) => time - (times[index] ?? time));
    return gaps.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...gaps) / TOLERANCE_DIVISOR;
  }

  private static findNearest(reading: MetricReading, time: number, tolerance: number): number | undefined {
    const candidates = reading.values.map((value, index) => ({
      value,
      distance: Math.abs((reading.series?.timestampsSec[index] ?? Number.POSITIVE_INFINITY) - time),
    }));
    const nearest = candidates.toSorted((first, second) => first.distance - second.distance)[0];
    return nearest !== undefined && nearest.distance <= tolerance ? nearest.value : undefined;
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
    return value === undefined ? {} : { [key]: NetDataMetricUtil.round(value) } as Partial<Record<Key, number>>;
  }

  private static round(value: number): number {
    return Math.round(value * ROUNDING_FACTOR) / ROUNDING_FACTOR;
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

  private static readMagnitudes(series: CaproverNetDataSeries | undefined, dimension: string): number[] {
    return NetDataMetricUtil.readBuckets(series, [dimension]).map((bucket) => Math.abs(bucket));
  }

  private static readMagnitude(series: CaproverNetDataSeries | undefined, dimension: string): number | undefined {
    return NetDataMetricUtil.getAverage(NetDataMetricUtil.readMagnitudes(series, dimension));
  }

  private static getAverage(values: number[]): number | undefined {
    return values.length === 0 ? undefined : values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private static findPeak(values: number[]): number | undefined {
    return values.length === 0 ? undefined : Math.max(...values);
  }
}
