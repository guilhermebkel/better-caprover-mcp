import type { RiskTier } from "@/Protocols/AccessProtocol.ts";
import type {
  CaproverClientPort,
  CaproverServerMetrics,
  ServerMetricsRange,
  ServerMetricsRequest,
} from "@/Protocols/CaproverClientProtocol.ts";
import type { GetServerMetricsInput } from "@/Protocols/MonitoringInputProtocol.ts";
import type { OperationPort, OperationResult } from "@/Protocols/OperationProtocol.ts";
import { GetServerMetricsInputSchema } from "@/Schemas/MonitoringInputSchema.ts";
import { GetServerMetricsOutputSchema } from "@/Schemas/MonitoringOutputSchema.ts";

const DEFAULT_WINDOW_MINUTES = 5;

export class GetServerMetricsOperation implements OperationPort<GetServerMetricsInput> {
  static readonly NAME = "getServerMetrics";

  readonly description = "Read-only. Reads how the whole server is doing from NetData: CPU and memory (average and peak percent), "
    + "load, disk and network, over the last `minutes` or a fixed range `from` to `to` (up to 7 days). "
    + "With `points` it also returns `series`: one entry per slice with its time `at` (UTC), to see when a value rose. "
    + "NetData has no numbers per app: for an app use `get_app_runtime`; for alerts use `list_net_data_alerts`. "
    + "NetData must be on: see `set_net_data`. It returns one object; a number with no data is left out and named in `missingMetrics`.";

  readonly inputSchema = GetServerMetricsInputSchema;

  readonly outputSchema = GetServerMetricsOutputSchema;

  readonly risk: RiskTier = "read";

  constructor(private readonly client: CaproverClientPort) {}

  async execute(input: GetServerMetricsInput): Promise<OperationResult> {
    const range: ServerMetricsRange = input.from !== undefined && input.to !== undefined
      ? { from: input.from, to: input.to }
      : { minutes: input.minutes ?? DEFAULT_WINDOW_MINUTES };
    const request: ServerMetricsRequest = input.points === undefined ? { range } : { range, points: input.points };
    const metrics = await this.client.getServerMetrics(request);
    return { summary: GetServerMetricsOperation.describe(metrics), data: { ...metrics } };
  }

  private static describe(metrics: CaproverServerMetrics): string {
    const window = metrics.from !== undefined && metrics.to !== undefined
      ? `from ${metrics.from} to ${metrics.to}`
      : `over the last ${metrics.windowMinutes} minutes`;
    const cpu = metrics.cpuAveragePercent === undefined ? "no CPU number" : `CPU ${metrics.cpuAveragePercent}%`;
    const ram = metrics.ramUsedAveragePercent === undefined ? "no memory number" : `memory ${metrics.ramUsedAveragePercent}%`;
    const points = metrics.series === undefined ? "" : ` ${metrics.series.length} points.`;
    return `Server ${window}: ${cpu}, ${ram}.${points}`;
  }
}
