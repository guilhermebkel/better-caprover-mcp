# better-caprover-mcp

An unofficial MCP server for CapRover.

Terms marked *planned* have no code yet; they are the vocabulary the docs already use.

## Language

**CapRover**:
The self-hosted platform that runs apps in Docker on one or more servers. This project is not affiliated with it.
_Avoid_: Captain (that is the name of its dashboard), the PaaS

**Operation**:
One thing the server can do on a CapRover server, such as listing apps or deploying an image. It has a name, a strict input schema, a risk tier and a description. One operation matches one method of the CapRover SDK, or a composite of several. Operations are in `src/Operations/`.
_Avoid_: tool (that is how a client sees an operation), endpoint, command

**Manifest**:
The single list of operations, `src/Surfaces/OperationManifestSurface.ts`. The surfaces read it. The SDK drift check reads `scripts/sdk-coverage.json`, which says for every SDK method if it is an operation, planned, excluded or internal.
_Avoid_: catalog, registry

**Surface**:
A way of exposing the operations over MCP. The `tools` surface exposes named tools; the `code` surface exposes two tools, `search` and `execute`. `CAPROVER_MCP_SURFACE` picks `tools` (the default), `code` or `both`.
_Avoid_: mode (that means the access mode), interface

**Remote HTTP**:
An optional way to run the MCP server with Streamable HTTP (`better-caprover-mcp serve --http`) so a client on another host can connect. Each instance uses one CapRover server (`CAPROVER_URL` / `CAPROVER_PASSWORD`). Local stdio remains the default. `CAPROVER_MCP_TRANSPORT=http` selects HTTP without changing the command (for deployments that only set environment variables); `stdio` is the default. `CAPROVER_MCP_HTTP_TOKEN` protects non-local binds.
_Avoid_: SSE-only transport

**Toolset**:
A group of operations the `tools` surface turns on together, such as `apps` or `domains`. `CAPROVER_MCP_TOOLSETS` picks them; the default is `core,apps,domains,oneclick` so the tool list stays short. The list is in `docs/product/risk-tiers.md`.
_Avoid_: category, bundle

**NetData**:
The monitoring container CapRover can start (`get_net_data`, `set_net_data`). This server reads its alerts and its numbers for the whole server through `<CAPROVER_URL>/net-data-monitor`, with the session cookie that the CapRover login sets (`docs/adr/0016-netdata-is-read-through-the-caprover-dashboard-path.md`). It has no numbers per app.
_Avoid_: monitoring tool, Netdata

**Branch image**:
The Docker image that every push to a branch other than `main` publishes, tagged with the branch name (`feat/x` is `feat-x`), so a change can run on a CapRover before it is merged. A release writes the version tags and `latest`, never this one (`docs/product/releasing.md`).
_Avoid_: preview, snapshot

**Password**:
The one credential of a CapRover server, with at most 29 characters. There is no user name and no two-factor code (`docs/adr/0010-the-server-logs-in-with-the-password-only.md`).
_Avoid_: login, account, user

**Access mode**:
How much the server may do: `readonly` (the default), `operate` or `admin`. The mode decides which risk tiers are registered at all.
_Avoid_: permission level, role

**Risk tier**:
What an operation can do to the server: `read`, `write`, `destructive` or `critical`. A critical operation needs `admin` and `CAPROVER_MCP_ALLOW_CRITICAL=1`. Eight operations are critical: the ones that can lock the server out or break every app (`docs/product/risk-tiers.md`).
_Avoid_: severity, level

**Elicitation**:
The MCP feature by which the server asks the person a question through the client. When the client supports it, a destructive or critical call that holds a valid confirmation token still asks the person before it runs; a decline or a cancel stops it. When the client cannot ask, the token alone applies.
_Avoid_: prompt, popup

**Guide topic**:
A short document the server serves by name (`modes`, `code-mode`, `app-definition`, `env-vars`, `deploy`, `errors`) through the `get_guide` operation and as the resource `caprover://docs/<topic>`. An error that needs a topic names it.
_Avoid_: help page, manual

**Batch**:
An operation that applies one change to a list of items, one call per item, in order. It stops at the first failure and returns `applied` and `notApplied`. CapRover has no transactions, so the applied items stay applied and a batch is never called atomic.
`bulk_env_update` is a batch; its name comes from the plan of the diagnostics phase.
_Avoid_: bulk, transaction

**Finding**:
One fact that a diagnosis rule found, returned by `diagnose_app` and `find_issues`. It has a `severity` (`error`, `warning` or `info`), a `kind` from a closed list, a one-sentence `statement` and the `evidence` (the field or the log lines that show it, redacted). A finding never says what to change, and log text appears only inside `evidence`, as data. The rules are in `src/Utils/DiagnosisRuleUtil.ts`; a rule whose input CapRover cannot give is skipped and named in `rulesSkipped`.
_Avoid_: alert, issue (that means a GitHub issue), recommendation

**Policy**:
The rule of which risk tiers a mode allows, kept in `PolicyService`. `OperationRunnerService` applies it to every call, together with `dry_run`, the confirmation of destructive calls and the masking of secrets.
_Avoid_: guard, middleware

**Confirmation token**:
The code that a destructive or critical operation returns with its preview. It is tied to that exact call (the operation and its inputs), works once and expires after 5 minutes. The server keeps it in memory, so a restart cancels it.
_Avoid_: nonce, approval code

**Code Mode**:
The pattern where the model writes a short script against a typed API and the server runs it, instead of calling one tool per step. This project offers it as the `code` surface.
_Avoid_: scripting, eval

**Sandbox**:
The QuickJS runtime in which the `code` surface runs the model's script: no network, no files, no modules, and only `caprover.*` to call. A new one starts for every `execute`, with limits on computing time, memory, stack, calls and output.
_Avoid_: VM, container

**Dry run**:
A call that changes nothing and returns the plan: what the operation would do. Every write operation accepts it, and it makes no write call on CapRover.
_Avoid_: preview, simulate

**Confirmation**:
The step before a destructive operation runs: first call returns what would be lost and a code tied to that preview; the second call carries `user_confirmed` and the code. Asking the person directly through the client (elicitation) is *planned*.
_Avoid_: approval, ack

**GEO**:
Generative engine optimization: making the landing page easy for AI assistants to read and cite, with the text in the HTML, a `llms.txt` file and JSON-LD that matches the visible text. It is checked by `pnpm check:seo` and described in `docs/seo-standards.md`.
_Avoid_: AEO (the same work under another name)

**Performance budget**:
A limit that a script checks on the landing page: the gzipped size of a group of files (`pnpm check:budgets`), or a Lighthouse score or timing (`pnpm perf`). Each limit and its reason are in `docs/adr/0018-landing-page-checks-budgets-and-self-hosted-fonts.md`.
_Avoid_: target, goal
