# DSG Admin for DayZ

**Pre-Alpha. Unsupported development build. Do not use in production.**

**Local testing only.** DayZDiag 1.30 accepted an untrusted HTTPS certificate with the wrong hostname. Until the production server passes the transport checks, this mod accepts only the public test credentials and a receiver on `https://127.0.0.1`. Workshop uploads are blocked.

This dedicated server mod sends periodic health snapshots. Players need no mod. The first start creates an inactive profile, and the game server can run without a reachable API.

Read the [operator and developer guides](doc/), [traffic disclosure](PRIVACY.md) and [public API contract](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/v0.1.0-pre.1). The current source targets candidate `0.1.0-pre.1`.

[MIT license](LICENSE) for the original source. DayZ and its tools have separate terms.
