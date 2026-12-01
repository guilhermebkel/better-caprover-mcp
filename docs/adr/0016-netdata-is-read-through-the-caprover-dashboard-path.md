# NetData is read through the CapRover dashboard path

CapRover starts NetData as a container and serves it under its own address, `<CAPROVER_URL>/net-data-monitor`. The two operations that read server metrics and alerts (`get_server_metrics`, `list_net_data_alerts`) call that path. This ADR says how, and why the rule "the only network exit is `CAPROVER_URL`" still holds.

## Decision

- The server calls only `<CAPROVER_URL>/net-data-monitor/api/v1/...`: the same host as every other call. There is no second network exit and the host never comes from the model or from the `netDataUrl` that CapRover reports.
- The path is protected by a session cookie, not by the `x-captain-auth` header. `POST /api/v2/login` answers with the usual token in the body and, in the same reply, `Set-Cookie: captainCookieAuth=<token>`. The cookie is signed with another key, so the token of the body does not work as a cookie. The adapter logs in with the same password, keeps the cookie in memory, sends it as `Cookie: captainCookieAuth=<value>` and logs in again once when CapRover answers `1106` (the cookie is rejected).
- Only two NetData routes are used, both read-only: `/api/v1/alarms` (with `?all`) and `/api/v1/data`. The chart names are fixed in code (`system.cpu`, `system.ram`, `system.io`, `system.ip`, `system.load`); the model never writes a path. The time range is the one part of the query that comes from the input: the server turns `minutes`, or `from` and `to` (ISO 8601), into the `after` and `before` seconds of NetData, at most 7 days, and `points` into the number of slices (2 to 60). The model never writes the query itself.
- NetData `v1.34.1` is the version the CapRover image ships. It has no `/api/v2` or `/api/v3`, and the management API (`/api/v1/manage/health`) answers 403 outside localhost, so silencing alerts is not an operation. `/netdata.conf` is not read: it exposes the whole configuration.
- NetData in CapRover reports the host only. The image has no per-container charts (no `cgroup.*`), on two servers checked. Per-app numbers stay with `get_app_runtime` and `list_apps_runtime`.
- When NetData is off, the path answers HTTP 500 with `NetData is not running!`. The operations turn it into an error that names `set_net_data`.
- The cookie, like the password, never reaches a log or an answer: error texts pass through `RedactUtil` with both values.

## Considered options

- A second adapter with its own configuration (`NETDATA_URL`): rejected. It adds a setting, a second network exit and a second credential, to reach what `CAPROVER_URL` already reaches.
- Calling the `netDataUrl` that `get_net_data` returns: rejected. The value comes from the server and does not carry a scheme, and following it would make the destination data, not configuration.
- A generic "query NetData" operation that takes a chart and options: rejected. It copies an endpoint, returns series the model has to sift, and opens the path to anything NetData serves, including its configuration.

## Consequences

- A new file in `src/Adapters/CapRover/` does the cookie login and the reads; `CaproverClientAdapter` stays the one door the operations use.
- A CapRover with two-factor login on is still unsupported (ADR 0010); the cookie login fails the same way.
- If CapRover updates its NetData image to one with `/api/v3` or per-container charts, the fixed chart list is the part to revisit.
