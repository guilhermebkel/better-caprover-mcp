import { z } from "zod";
import {
  buildChangeOutputSchema,
  buildListOutputSchema,
  buildReadOutputSchema,
  CountOutputSchema,
  FlagOutputSchema,
  RowListOutputSchema,
  TextListOutputSchema,
  TextOutputSchema,
} from "@/Schemas/OutputSchema.ts";

export const GetNetDataOutputSchema = buildReadOutputSchema({
  isEnabled: FlagOutputSchema,
  netDataUrl: TextOutputSchema,
  configuredChannels: TextListOutputSchema,
});

export const SetNetDataOutputSchema = buildChangeOutputSchema({
  isEnabled: FlagOutputSchema,
  previousIsEnabled: FlagOutputSchema,
});

export const GetGoAccessOutputSchema = buildReadOutputSchema({
  isEnabled: FlagOutputSchema,
  rotationFrequencyCron: TextOutputSchema,
});

export const SetGoAccessOutputSchema = buildChangeOutputSchema({
  isEnabled: FlagOutputSchema,
  rotationFrequencyCron: TextOutputSchema,
  logRetentionDays: CountOutputSchema,
});

export const ListGoAccessReportsOutputSchema = buildListOutputSchema("reports");

export const ListNetDataAlertsOutputSchema = buildListOutputSchema("alerts");

export const GetServerMetricsOutputSchema = buildReadOutputSchema({
  windowMinutes: CountOutputSchema,
  from: z.optional(TextOutputSchema),
  to: z.optional(TextOutputSchema),
  cpuAveragePercent: z.optional(CountOutputSchema),
  cpuPeakPercent: z.optional(CountOutputSchema),
  ramUsedAveragePercent: z.optional(CountOutputSchema),
  ramUsedPeakPercent: z.optional(CountOutputSchema),
  ramTotalMib: z.optional(CountOutputSchema),
  loadAverage1m: z.optional(CountOutputSchema),
  loadAverage5m: z.optional(CountOutputSchema),
  loadAverage15m: z.optional(CountOutputSchema),
  diskReadKibPerSec: z.optional(CountOutputSchema),
  diskWriteKibPerSec: z.optional(CountOutputSchema),
  networkInKilobitsPerSec: z.optional(CountOutputSchema),
  networkOutKilobitsPerSec: z.optional(CountOutputSchema),
  missingMetrics: TextListOutputSchema,
  series: z.optional(RowListOutputSchema),
});
