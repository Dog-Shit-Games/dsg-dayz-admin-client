# Outbound traffic

Use a dedicated credential pair for each server. DayZDiag 1.30 accepted an untrusted certificate with the wrong hostname. Dedicated server behavior is unverified. Use a trusted receiver without redirects.

This server-only mod sends one type of message. It initiates requests only at the configured HTTP or HTTPS origin in `$profile:DSGAdmin/config.json`. The mod has no default service, secondary endpoint, tracking pixel, update check or inbound control channel. HTTPS uses native TLS. HTTP sends the client ID, API key and all enabled telemetry in cleartext. Anyone on the network path could read or modify reports and reuse the key. We recommend verified HTTPS on public or untrusted networks. As with any connection, the receiver can observe the source network address and time.

## What leaves the host

After mission start an enabled, valid profile schedules an asynchronous `POST /api/v1/heartbeat` with JSON. The [candidate contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/f40f9c00fce002756c9e2d514f3272d016848252) is `0.2.0-pre.3`. It uses a single `auth` object containing `client_id` and `api_key`. Treat the entire request as sensitive. Do not log bodies in your backend or proxy. The mod never puts credentials in a URL or retries using another authentication method.

The receiver sees the following additional fields.

| Field | Data sent |
| --- | --- |
| `instance_id` | A non-secret lowercase UUID v4 generated locally when the reporter starts. It links attempts during this run. A new run gets a new ID distinct from the registration ID. |
| `sequence_number` | An integer starting at 1, consumed by every attempted POST, including failures. The receiver may see gaps. |
| `capabilities` | Always `reports_status`. Adds `reports_performance` only alongside a server FPS reading and `reports_inventory` only alongside a list or reference. A final attempt adds only `reports_shutdown` to `reports_status`. |
| `agent` | The name `dsg-dayz-admin-client` and version `0.2.1`. |
| `server` | The display label `DayZ Server`, the game version, map and player capacity. |
| `status` | Process uptime in seconds, aggregate player count and configured heartbeat interval in seconds. |
| `extensions.performance.server_fps` | Optional current dedicated server frame rate in whole frames per second, from 0 through 1000. This can reveal server load. Limit access to the receiving operator. |
| `extensions.inventory` | Optional run-local `revision` and, on full reports, `mods` with up to 32 approved names. Names and changes can reveal private deployments. Restrict access to the receiving operator. |
| `extensions.shutdown.mission_finish` | Optional boolean `true` only when the server runs its mission finish callback. This can reveal maintenance timing. |

The run ID and counter stay in memory. Neither grants access. No player names, player identifiers, coordinates, chat, player inventory or player rendering FPS are sent. During normal reporting the mod checks only for an empty JSON object on native success. It ignores the final attempt’s response. It never executes commands, reads response fields or logs response bodies.

The default interval is 15 seconds. A failed call delays the next sample with bounded exponential backoff and jitter. Missed samples are discarded. No telemetry queue is saved to disk. The mod logs fixed messages and suppresses repeated warnings for one hour. Debug mode adds startup and recovery messages without credentials or request bodies.

## Operator controls

All three optional features work over HTTP and HTTPS. Review existing grants before upgrading because matching HTTP files that older builds ignored can activate on restart. Each needs its own receiver approval and local opt-in for the exact `api_url` and `client_id`. Changing the scheme, host, port or registration invalidates the match. Remove old grant files before replacing a profile. Rotating a key alone leaves the local declarations unchanged.

[Server FPS](doc/install.md#optional-server-fps) is off by default. This adds no requests or local history. Remove `$profile:DSGAdmin/performance.txt` to stop sampling from the next attempt. Requests already in flight cannot be recalled. A receiver withdrawing permission must also clear its reading and notify the operator separately.

[Approved mod inventory](doc/install.md#optional-mod-inventory) requires separate consent and an explicit list in `$profile:DSGAdmin/inventory.txt`. Remove the file to stop reporting inventory on the next attempt. Only exact matches from that list are eligible. The client never sends the allowlist itself, unmatched names, mod paths, launch arguments, authors, versions, Workshop identifiers or ownership data. It keeps the current matched list and revision in memory for references and repair. No additional request or history file is created.

[Mission finish](doc/install.md#optional-mission-finish) is independently disabled by default. A matching `$profile:DSGAdmin/shutdown.txt` grants permission for at most one additional asynchronous heartbeat on the same route. Remove this file before mission finish to withdraw. The final snapshot includes fresh status and the indication only. Acceptance clears previous FPS and inventory. The client never waits for delivery or schedules a retry.

Keep the profile readable only by the server account and trusted operators. Use the public example pair only with the test receiver. Revoke exposed credentials at the receiver. Disable telemetry with `enabled: false` and restart, or remove the mod from `-serverMod`. Removing only the profile causes the next start to create an inactive one.

Use a direct endpoint. The native HTTP stack controls redirects and certificate validation. Follow-up testing is tracked in [DSG-02](https://github.com/Dog-Shit-Games/dsg-dayz-admin-client/issues/10). The operator of your chosen service determines how long it retains telemetry. Steam distribution and DayZ's own network activity are separate from this mod.
