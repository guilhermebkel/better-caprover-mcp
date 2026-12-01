import type { ControlFields } from "@/Protocols/ControlProtocol.ts";
import type { CaproverNetDataAlertState } from "@/Protocols/CaproverClientProtocol.ts";
import type { ListInput } from "@/Protocols/ListProtocol.ts";

export type SetNetDataInput = Pick<ControlFields, "dry_run"> & { is_enabled: boolean };

export type SetGoAccessInput = Pick<ControlFields, "dry_run"> & {
  is_enabled: boolean;
  rotation_frequency_cron?: string;
  log_retention_days?: number;
};

export type ListGoAccessReportsField = "domainName" | "reportName" | "lastModifiedAt" | "reportUrl";

export type ListGoAccessReportsInput = ListInput<ListGoAccessReportsField> & { app_name: string };

export type ListNetDataAlertsField = "alertName" | "chartName" | "status" | "description" | "units" | "value" | "changedAt";

export type ListNetDataAlertsInput = ListInput<ListNetDataAlertsField> & { state?: CaproverNetDataAlertState };

export type GetServerMetricsInput = {
  minutes?: number;
  from?: string;
  to?: string;
  points?: number;
};
