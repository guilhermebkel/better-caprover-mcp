import type { RiskTier } from "@/Protocols/AccessProtocol.ts";
import type { CaproverClientPort } from "@/Protocols/CaproverClientProtocol.ts";
import type { GetServerMetricsInput } from "@/Protocols/MonitoringInputProtocol.ts";
import type { OperationPort, OperationResult } from "@/Protocols/OperationProtocol.ts";
import { GetServerMetricsInputSchema } from "@/Schemas/MonitoringInputSchema.ts";
import { GetServerMetricsOutputSchema } from "@/Schemas/MonitoringOutputSchema.ts";

const DEFAULT_WINDOW_MINUTES = 5;

export class GetServerMetricsOperation implements OperationPort<GetServerMetricsInput> {
  static readonly NAME = "getServerMetrics";

  readonly description = "Read-only. Reads how the whole server is doing from NetData over the last minutes: CPU and memory "
    + "(average and peak percent), load, disk read and write, and network in and out. "
    + "Use it to tell if the server is overloaded; NetData in CapRover has no numbers per app, so for one app use "
    + "`get_app_runtime`, and for alerts use `list_net_data_alerts`. NetData must be on: see `get_net_data` and `set_net_data`. "
    + "It always returns one object; a number that NetData has no chart for is left out and its name is in `missingMetrics`.";

  readonly inputSchema = GetServerMetricsInputSchema;

  readonly outputSchema = GetServerMetricsOutputSchema;

  readonly risk: RiskTier = "read";

  constructor(private readonly client: CaproverClientPort) {}

  async execute(input: GetServerMetricsInput): Promise<OperationResult> {
    const metrics = await this.client.getServerMetrics(input.minutes ?? DEFAULT_WINDOW_MINUTES);
    const cpu = metrics.cpuAveragePercent === undefined ? "no CPU number" : `CPU ${metrics.cpuAveragePercent}%`;
    const ram = metrics.ramUsedAveragePercent === undefined ? "no memory number" : `memory ${metrics.ramUsedAveragePercent}%`;
    return {
      summary: `Server over the last ${metrics.windowMinutes} minutes: ${cpu}, ${ram}.`,
      data: { ...metrics },
    };
  }
}
