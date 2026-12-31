# DSG Admin for DayZ

**Pre-Alpha. Unsupported development build. Do not use in production.**

Configure the HTTP or HTTPS receiver and per-server credentials in the server profile. HTTP sends credentials and telemetry in cleartext. DayZ handles HTTPS using its native defaults. See the [traffic disclosure](PRIVACY.md) for known limitations. Breaking changes are expected.

This dedicated server mod sends periodic status snapshots. The default is `reports_status` alone. [Server FPS](doc/install.md#optional-server-fps) requires explicit receiver provisioning and operator opt-in. Players need no mod. The first start creates an inactive profile, and the game server can run without a reachable API.

Read the [operator and developer guides](doc/), [traffic disclosure](PRIVACY.md) and [public API contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/a09a78a45dedb50db1b836e0110e7f5dec7344f4). This development branch retains the `0.2.0` baseline and targets candidate `0.2.0-pre.2` for optional FPS.

[MIT license](LICENSE) for the original source. DayZ and its tools have separate terms.
