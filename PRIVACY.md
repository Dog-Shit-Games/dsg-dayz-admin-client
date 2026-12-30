# Outbound traffic

**Do not use real keys.** DayZDiag 1.30 accepted a certificate it should have rejected. PA-05 restricts this build to the public disposable fixture and a literal `https://127.0.0.1` origin with an optional port. Keep the test receiver local and configure it to never redirect.

This server-only mod sends one type of message. It initiates requests only at the loopback origin in `$profile:DSGAdmin/config.json`. The mod has no default service, secondary endpoint, tracking pixel, update check or inbound control channel. TLS negotiation occurs before sending a heartbeat. As with any connection, the receiver can observe the source network address and time.

## What leaves the host

After mission start an enabled, valid profile schedules an asynchronous `POST /api/v1/heartbeat` with JSON. The [candidate contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec) is `0.1.0-pre.1`. It uses a single `auth` object containing `client_id` and `api_key`. Treat the entire request as sensitive. Do not log bodies in your backend or proxy. The mod never puts credentials in a URL or retries using another authentication method.

The remaining fields are the server label (`DayZ` plus the first eight characters of the client ID), map, game and mod versions, player count, player capacity, process uptime in seconds and configured heartbeat interval. Only the count of in-game players leaves the process. No player names, identifiers, coordinates, chat or inventory are collected for the payload. The mod ignores response bodies and executes no commands.

The default interval is 15 seconds. A failed call delays the next sample with bounded exponential backoff and jitter. Missed samples are discarded. No telemetry queue is saved to disk. The mod logs fixed messages and suppresses repeated warnings for one hour. Debug mode adds startup and recovery messages without credentials or request bodies.

## Operator controls

Keep the profile readable only by the server account and trusted operators. The public test pair grants no access to a real backend. Use an isolated receiver with disposable data. Disable telemetry with `enabled: false` and restart, or remove the mod from `-serverMod`. Removing only the profile causes the next start to create an inactive one.

Use a direct local HTTPS route. The native HTTP stack controls redirects and certificate validation. [Verify these behaviors with disposable credentials](doc/testing.md) before any real use. The operator of your chosen service determines how long it retains telemetry. Steam distribution and DayZ's own network activity are separate from this mod.
