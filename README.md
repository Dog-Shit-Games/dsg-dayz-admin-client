# DSG Admin for DayZ

**Pre-Alpha. Unsupported development build. Do not use in production.**

Configure the HTTP or HTTPS receiver and per-server credentials in the server profile. HTTP sends credentials and telemetry in cleartext. We recommend verified HTTPS on public or untrusted networks. DayZ handles HTTPS using its native defaults. See the [traffic disclosure](PRIVACY.md) for known limitations. Breaking changes are expected.

This dedicated server mod sends periodic status snapshots. The default is `reports_status` alone. [Server FPS](doc/install.md#optional-server-fps), [approved mod inventory](doc/install.md#optional-mod-inventory) and [mission finish](doc/install.md#optional-mission-finish) each require explicit receiver provisioning and operator opt-in for the exact HTTP or HTTPS origin and registration. Players need no mod. The first start creates an inactive profile, and the game server can run without a reachable API.

Read the [operator and developer guides](doc/), [traffic disclosure](PRIVACY.md) and [public API contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/f40f9c00fce002756c9e2d514f3272d016848252). This development branch retains the `0.2.0` baseline and targets candidate `0.2.0-pre.3` for optional FPS, inventory and mission finish.

[MIT license](LICENSE) for the original source. DayZ and its tools have separate terms.
