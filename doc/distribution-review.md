# PA-07 distribution review

Reviewed 2026-12-30 for [DSG Admin 0.2.0](https://github.com/Dog-Shit-Games/dsg-dayz-admin-client/tree/9bffdf7ea5151a24ccce8d0c29d0781dcdbabea9).

**Decision.** The review found no rights blocker to publishing DSG's original source under MIT or sharing the reviewed server mod free of charge on the [DayZ Workshop](https://steamcommunity.com/workshop/about/?appid=221100) for noncommercial play. This assessment assumes the publisher has authority from the contributors and owns or has permission to submit the preview. Commercial use remains open under DSG-03. This record does not authorize an upload.

## Files reviewed

- The local PBO contains verbatim copies of `config.cpp` and the four DSG mission scripts. [The configuration](../src/dsgadmin/config.cpp) references DayZ's `DZ_Data` and `Mission` at runtime. No bundled game assets, third-party mods or vendored libraries were identified.
- The other five files are the PBO signature, public key, `mod.cpp`, privacy disclosure and `LICENSE.txt`. The license matches the [MIT notice](../LICENSE) byte for byte. Keep the copyright and permission notices with copies of the original code. The license covers DSG's contributions only.
- The [release script](../scripts/release.ps1) uses DayZ Tools locally. Keep build tools, test fixtures, server profiles, credentials and private keys out of the upload. The separate local preview shows DSG lettering, a pulse line and a pre-alpha label. No Bohemia logo or game imagery was visible.

## Verification

The local release manifest matched all six files in `dist/0.2.0/@DSGAdmin`, with no extras. The recorded commit matched tag `v0.2.0`. All five PBO members matched the checkout byte for byte. DSCheckSignatures verified the PBO against the packaged public key. No private key, embedded credential or profile was found. The PBO SHA-256 was `8c5118d6671354e59e5ed9eba39ceeb8ccde747157f3ebbe4e928db53787ff07`.

The packaged [traffic disclosure](../PRIVACY.md) matched the source copy. The [reporter](../src/dsgadmin/scripts/5_mission/DSGReporter.c) schedules one asynchronous JSON POST to the configured origin at `/api/v1/heartbeat` after mission start. Only one request can be pending. Success schedules the configured interval, failure backs off and a missing callback pauses further sends. Native redirects and TLS remain engine-controlled.

The [serializer](../src/dsgadmin/scripts/5_mission/DSGHeartbeat.c) sends the profile credentials, run ID, sequence, capability, agent name and version, server label, game version, map, capacity, uptime, player count and reporting interval. Only the count leaves the player list. The mod's log calls use fixed messages. No other destination, player identity or command channel appeared in the reviewed code.

All 12 client checks passed. The local receiver showed five online 0.2.0 agents. [PA-07](https://github.com/Dog-Shit-Games/dsg-dayz-admin-client/issues/5) records earlier request observations. This review used the packaged code and receiver output without capturing raw credentials or independently tracing all native network traffic. It covers the local artifact only.

## Terms applied

The [DayZ EULA](https://store.steampowered.com/eula/221100_eula_0) distinguishes game assets from content created with separately licensed tools. The [DayZ Tools EULA](https://store.steampowered.com/eula/830640_eula_0) restricts the tools and their output to noncommercial use without permission, prohibits redistribution of the tools and requires content to respect third-party rights and game operation.

Under [Steam Subscriber Agreement §6](https://store.steampowered.com/subscriber_agreement/#6), the uploader must be a creator authorized to submit all contributions, including artwork, and grant Valve rights to distribute and promote them. Check any additional terms Steam presents to the publishing account. Follow the [release checklist](release.md) for each build and review changes to the files, artwork and terms.

## Questions for DSG-03

1. Can a separately developed paid dashboard process aggregate reports from this freely available agent while operators retain a choice of compatible receivers? Ask Bohemia whether that arrangement needs commercial permission for the Tools-built mod. Its [content usage rules](https://www.bohemia.net/en/community/game-content-usage-rules) distinguish independently created services from uses of its tools or intellectual property.
2. What permission should DSG give an approved monetized server operator for this mod? Bohemia's [server monetization FAQ](https://www.bohemia.net/en/monetization/faq) requires server approval and rights to the mods used. That process does not establish permission to sell a hosted service.
