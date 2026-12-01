import type { RiskTier } from "@/Protocols/AccessProtocol.ts";
import type {
  CaproverClientPort,
  CaproverNetDataAlert,
  CaproverNetDataAlertStatus,
} from "@/Protocols/CaproverClientProtocol.ts";
import type { ListNetDataAlertsInput } from "@/Protocols/MonitoringInputProtocol.ts";
import type { OperationPort, OperationResult } from "@/Protocols/OperationProtocol.ts";
import { ListNetDataAlertsInputSchema } from "@/Schemas/MonitoringInputSchema.ts";
import { ListNetDataAlertsOutputSchema } from "@/Schemas/MonitoringOutputSchema.ts";
import { ListUtil } from "@/Utils/ListUtil.ts";

const STATUS_TO_RANK: Record<CaproverNetDataAlertStatus, number> = { critical: 0, warning: 1, clear: 2, unknown: 3 };

const sortBySeverity = (alerts: CaproverNetDataAlert[]): CaproverNetDataAlert[] => alerts.toSorted((first, second) => {
  const byStatus = STATUS_TO_RANK[first.status] - STATUS_TO_RANK[second.status];
  return byStatus === 0 ? first.alertName.localeCompare(second.alertName) : byStatus;
});

export class ListNetDataAlertsOperation implements OperationPort<ListNetDataAlertsInput> {
  static readonly NAME = "listNetDataAlerts";

  readonly description = "Read-only. Lists the NetData alerts of the server: name, chart, status (critical, warning, clear), "
    + "a description, the value with its units and when the status last changed, worst first. "
    + "Use it to see what is wrong on the server itself; for the numbers behind an alert, use `get_server_metrics`; "
    + "for one app, use `diagnose_app`. NetData must be on: see `get_net_data` and `set_net_data`. "
    + "It returns `alerts` (empty when nothing is raised), `total` and `isTruncated`; "
    + "raise `limit` or set `filter` when `isTruncated` is true.";

  readonly inputSchema = ListNetDataAlertsInputSchema;

  readonly outputSchema = ListNetDataAlertsOutputSchema;

  readonly risk: RiskTier = "read";

  constructor(private readonly client: CaproverClientPort) {}

  async execute(input: ListNetDataAlertsInput): Promise<OperationResult> {
    const alerts = await this.client.listNetDataAlerts(input.state ?? "raised");
    return ListUtil.buildResult({ noun: "alerts", rows: sortBySeverity(alerts), input });
  }
}
