import type { CaproverNetDataSeries } from "@/Protocols/CaproverClientProtocol.ts";

export type NetDataMetricName = "cpu" | "ram" | "load" | "disk" | "network";

export type NetDataMetricSeries = {
  cpu?: CaproverNetDataSeries;
  ram?: CaproverNetDataSeries;
  load?: CaproverNetDataSeries;
  io?: CaproverNetDataSeries;
  network?: CaproverNetDataSeries;
};

export type NetDataReply = {
  httpStatus: number;
  text: string;
};

export type MetricPointField = "cpuPercent"
  | "ramUsedPercent"
  | "loadAverage1m"
  | "diskReadKibPerSec"
  | "diskWriteKibPerSec"
  | "networkInKilobitsPerSec"
  | "networkOutKilobitsPerSec";

export type MetricReading = {
  series: CaproverNetDataSeries | undefined;
  values: number[];
};

export type MetricsWindow = {
  rangeQuery: string;
  windowMinutes: number;
  bounds: {
    from?: string;
    to?: string;
  };
};
