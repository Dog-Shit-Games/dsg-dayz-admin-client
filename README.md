# DSG Admin for DayZ

**Pre-Alpha. Unsupported development build. Do not use in production.**

Configure the HTTP or HTTPS receiver and per-server credentials in the server profile. HTTP sends credentials and telemetry in cleartext. We recommend verified HTTPS on public or untrusted networks. DayZ handles HTTPS using its native defaults. See the [traffic disclosure](PRIVACY.md) for known limitations. Breaking changes are expected.

This dedicated server mod sends periodic status snapshots. The default is `reports_status` alone. [Server FPS](doc/install.md#optional-server-fps), [mod inventory](doc/install.md#optional-mod-inventory) and [mission finish](doc/install.md#optional-mission-finish) are independent switches under [capabilities](doc/install.md#capabilities) in `config.json`. Players need no mod. The first start creates an inactive profile, and the game server can run without a reachable API.

Read the [operator and developer guides](doc/), [traffic disclosure](PRIVACY.md) and [public API contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/99a609a7492fea557654b00c55eb7e0429aacde8). Version `0.2.2` retains the `0.2.0` baseline and targets candidate `0.2.0-pre.4` for optional FPS, inventory and mission finish.

[MIT license](LICENSE) for the original source. DayZ and its tools have separate terms.
