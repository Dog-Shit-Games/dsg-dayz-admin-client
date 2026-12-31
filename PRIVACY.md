# Outbound traffic

Use a dedicated credential pair for each server. DayZDiag 1.30 accepted an untrusted certificate with the wrong hostname. Dedicated server behavior is unverified. Use a trusted receiver without redirects.

This server-only mod sends one type of message. It initiates requests only at the configured HTTP or HTTPS origin in `$profile:DSGAdmin/config.json`. The mod has no default service, secondary endpoint, tracking pixel, update check or inbound control channel. HTTPS uses native TLS. HTTP sends the client ID, API key and all enabled telemetry in cleartext. Anyone on the network path could read or modify reports and reuse the key. We recommend verified HTTPS on public or untrusted networks. As with any connection, the receiver can observe the source network address and time.

## What leaves the host

After mission start an enabled, valid profile schedules an asynchronous `POST /api/v1/heartbeat` with JSON. The [candidate contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/6d8cbbfab046b98666a58b97d209477b33ad05bf) is `0.2.0-pre.5`. It uses a single `auth` object containing `client_id` and `api_key`. Treat the entire request as sensitive. Do not log bodies in your backend or proxy. The mod never puts credentials in a URL or retries using another authentication method.

The receiver sees the following additional fields.

| Field | Data sent |
| --- | --- |
| `instance_id` | A non-secret lowercase UUID v4 generated locally when the reporter starts. It links attempts during this run. A new run gets a new ID distinct from the registration ID. |
| `sequence_number` | An integer starting at 1, consumed by every attempted POST, including failures. The receiver may see gaps. |
| `capabilities` | Always `reports_status`. Adds `reports_performance` only alongside a server FPS reading and `reports_inventory` only alongside a list or reference. A final attempt adds only `reports_shutdown` to `reports_status`. |
| `agent` | The name `dsg-dayz-admin-client` and version `0.2.4`. |
| `server` | The display label `DayZ Server`, the game version, map and player capacity. |
| `status` | Process uptime in seconds, aggregate player count and configured heartbeat interval in seconds. |
| `extensions.performance.server_fps` | Optional current dedicated server frame rate in whole frames per second, from 0 through 2147483647. This can reveal server load. Limit access to the receiving operator. |
| `extensions.inventory` | Optional run-local `revision` and, on full reports, `mods` with up to 32 distinct eligible mod names. Names and changes can reveal private deployments. Restrict access to the receiving operator. |
| `extensions.shutdown.mission_finish` | Optional boolean `true` only when the server runs its mission finish callback. This can reveal maintenance timing. |

The run ID and counter stay in memory. Neither grants access. No player names, player identifiers, coordinates, chat, player inventory or player rendering FPS are sent. During normal reporting the mod checks only for an empty JSON object on native success. It ignores the final attempt’s response. It never executes commands, reads response fields or logs response bodies.

The default interval is 15 seconds. A failed call delays the next sample with bounded exponential backoff and jitter. Missed samples are discarded. No telemetry queue is saved to disk. The mod logs fixed messages and suppresses repeated warnings for one hour. Debug mode adds startup and recovery messages without credentials or request bodies.

## Operator controls

The [capabilities](doc/install.md#capabilities) in `config.json` default to false. Review them before changing receivers. Restart after changes. Existing text files are ignored.

- `performance` adds server FPS to ordinary reports when available.
- `inventory` can expose private mod names. The first 32 eligible non-default, non-DLC names can be sent without an allowlist. The client keeps the last list and revision in memory for repair. It does not query mod paths, authors, Workshop IDs or versions.
- `shutdown` allows one extra asynchronous heartbeat with fresh status and a mission finish indication. The client never waits for it or retries it.

Keep the profile readable only by the server account and trusted operators. Use the public example pair only with the test receiver. Revoke exposed credentials at the receiver. Disable telemetry with `enabled: false` and restart, or remove the mod from `-serverMod`. Removing only the profile causes the next start to create an inactive one.

Use a direct endpoint. The native HTTP stack controls redirects and certificate validation. Follow-up testing is tracked in [DSG-02](https://github.com/Dog-Shit-Games/dsg-dayz-admin-client/issues/10). The operator of your chosen service determines how long it retains telemetry. Steam distribution and DayZ's own network activity are separate from this mod.
