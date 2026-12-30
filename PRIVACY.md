# Outbound traffic

**Do not use real keys.** DayZDiag 1.30 accepted a certificate it should have rejected. PA-05 restricts this build to the public disposable fixture and a literal `https://127.0.0.1` origin with an optional port. Keep the test receiver local and configure it to never redirect.

This server-only mod sends one type of message. It initiates requests only at the loopback origin in `$profile:DSGAdmin/config.json`. The mod has no default service, secondary endpoint, tracking pixel, update check or inbound control channel. TLS negotiation occurs before sending a heartbeat. As with any connection, the receiver can observe the source network address and time.

## What leaves the host

After mission start an enabled, valid profile schedules an asynchronous `POST /api/v1/heartbeat` with JSON. The [candidate contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/e0588fd6cc2fef7aca882da5b62d743cf22d4bd3) is `0.2.0-pre.1`. It uses a single `auth` object containing `client_id` and `api_key`. Treat the entire request as sensitive. Do not log bodies in your backend or proxy. The mod never puts credentials in a URL or retries using another authentication method.

The receiver sees the following additional fields.

| Field | Data sent |
| --- | --- |
| `instance_id` | A non-secret lowercase UUID v4 generated locally when the reporter starts. It links attempts during this run. A new run gets a new ID distinct from the registration ID. |
| `sequence_number` | An integer starting at 1, consumed by every attempted POST, including failures. The receiver may see gaps. |
| `capabilities` | Only `["reports_status"]`. |
| `agent` | The name `dsg-dayz-admin-client` and version `0.2.0`. |
| `server` | The display label `DayZ Server`, the game version, map and player capacity. |
| `status` | Process uptime in seconds, aggregate player count and configured heartbeat interval in seconds. |

The run ID and counter stay in memory. Neither grants access. No extensions, player names, player identifiers, coordinates, chat or inventory are sent. The mod checks only for an empty JSON object on native success. It never executes commands, reads response fields or logs response bodies.

The default interval is 15 seconds. A failed call delays the next sample with bounded exponential backoff and jitter. Missed samples are discarded. No telemetry queue is saved to disk. The mod logs fixed messages and suppresses repeated warnings for one hour. Debug mode adds startup and recovery messages without credentials or request bodies.

## Operator controls

Keep the profile readable only by the server account and trusted operators. The public test pair grants no access to a real backend. Use an isolated receiver with disposable data. Disable telemetry with `enabled: false` and restart, or remove the mod from `-serverMod`. Removing only the profile causes the next start to create an inactive one.

Use a direct local HTTPS route. The native HTTP stack controls redirects and certificate validation. [Verify these behaviors with disposable credentials](doc/testing.md) before any real use. The operator of your chosen service determines how long it retains telemetry. Steam distribution and DayZ's own network activity are separate from this mod.
