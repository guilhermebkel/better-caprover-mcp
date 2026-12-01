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
