# DSG Admin for DayZ

**Pre-Alpha. Unsupported development build. Do not use in production.**

**Testing only.** DayZDiag 1.30 accepted an untrusted HTTPS certificate with the wrong hostname. Until the production server passes the transport checks, this mod accepts only the public test credentials. You can configure a local or remote HTTPS receiver. Workshop uploads are blocked.

This dedicated server mod sends periodic status snapshots. It reports only the `reports_status` capability. Players need no mod. The first start creates an inactive profile, and the game server can run without a reachable API.

Read the [operator and developer guides](doc/), [traffic disclosure](PRIVACY.md) and [public API contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/e0588fd6cc2fef7aca882da5b62d743cf22d4bd3). Client `0.2.0` targets candidate `0.2.0-pre.1`. Use the matching receiver because the nested heartbeat payload replaces the earlier flat fields.

[MIT license](LICENSE) for the original source. DayZ and its tools have separate terms.
