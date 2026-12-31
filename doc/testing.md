# Testing and live rollout

## Fast checks

Run `node --test tests/check.mjs` with Node.js 22 or newer and Git. The workflow reads the public [candidate fixture](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/6d8cbbfab046b98666a58b97d209477b33ad05bf/examples). For the same comparison in PowerShell, set `$env:DSG_SPEC_DIR = '../dsg-dayz-admin-spec'` with the matching candidate checked out. Standard GitHub-hosted runners perform static checks and simulate seven days of retry arithmetic. They do not compile Enforce Script, exercise the game or use signing credentials.

## Synthetic release checks

Run `pwsh -NoProfile -File ./tests/package.ps1` with PowerShell 7.2 or newer. This is also part of the read-only public workflow. It creates temporary synthetic packages, including placeholder key and signature files. It checks both build modes and rejects modified, missing, extra and renamed files, mismatched versions and commits, malformed manifests, a changed package with a replacement manifest under a trusted digest, hard links and directory links. It uses no release credentials, Git tags, real packages, Steam session or signing tools. It does not exercise native signing, publication or rollback. See [offline verification](release.md#verify-an-archived-package-offline).

## Local receiver

**Native HTTPS follow-up (DSG-02).** On Windows, DayZDiag 1.30 accepted an untrusted certificate and a hostname mismatch. It also treated a 204 response as a failure. Production behavior is unverified. Use a disposable TLS certificate with a 127.0.0.1 IP subject alternative name. Do not change system trust settings to accommodate a failing test.

From the public spec checkout, run the following command with paths to your disposable certificate and private key. Keep the key outside both repositories.

```powershell
go run ./cmd/mock -listen 127.0.0.1:8443 -cert C:\test\chain.pem -key C:\test\key.pem
```

Use the [loopback example](../examples/loopback.json.example). Repeat with a remote test receiver by changing only `api_url`. Verify the selected receiver gets the heartbeat and the original receiver gets no further requests after restart. Never point the mock at production data.

## Dedicated server checks

Use an isolated test server with the packed PBO and no file patching. Record build, OS, map, player count and server version. Keep endpoints, credentials, logs and fleet details private.

1. Check first boot and restart. An empty profile should create an inactive file once. Confirm a modified profile survives a restart. Try disabled, truncated, oversized and invalid profiles and an unsupported scheme such as `ftp://`. Verify zero outbound calls and normal game startup, joins and shutdown.
2. Start the [spec mock over HTTPS](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/blob/6d8cbbfab046b98666a58b97d209477b33ad05bf/doc/testing.md) using the loopback address. Use only the public disposable fixture pair. Verify a direct JSON POST, HTTP 200 with `{}`, the nested `agent`, `server` and `status` fields, `capabilities` equal to `["reports_status"]`, no extensions or player identifiers and the configured interval at two different settings. Compare observed calls against [PRIVACY.md](../PRIVACY.md). Repeat with a plain HTTP test receiver and disposable credentials on an isolated network. Change only `api_url` and verify the same POST path and payload structure.
3. As a separate DSG-02 follow-up, check whether DayZ rejects untrusted certificates and mismatched hostnames. Use separate local test ports to exercise 301, 302, 307 and 308 responses to a different origin and to cleartext HTTP. Check that no credentials arrive there or appear in logs, including debug mode. Use only direct endpoints. The mod cannot override native redirect policy.
4. During live rollout, have the receiver simulate 401, 429, 503, slow responses and dropped connections. Confirm at most one pending call, no backlog, decreasing request frequency and a single fresh sample after recovery. A native timeout triggers backoff. Delay the callback past the 30-second warning and check that exactly one retry is scheduled on completion. A duplicate callback must leave any later pending request alone. If the engine loses a callback entirely, the mod suspends new requests until it completes or the mission restarts.
5. Compare frame times, server FPS, memory, log growth and join/leave behavior with telemetry off, working and disconnected under the same load. During a sustained outage, delays double to five minutes or the configured interval if longer, plus up to 10% jitter. Warnings are limited to once per hour. Check clean shutdown while a request is pending.

## Verify optional features on both schemes

Run each check below over HTTP and HTTPS using the same host and port in succession. For example, restart the mock on `127.0.0.1:8443` without `-cert` and `-key` for HTTP. Use disposable fixtures throughout. Try each switch individually and all three together. Restart after edits. Confirm profiles without capabilities still send only status even with old text files present. Check that HTTPS failures never trigger HTTP fallback.

## Optional server FPS

Set `capabilities.performance` to true and restart a test server with `-doLogs` and `logAverageFps` set to the heartbeat interval in seconds. The first ordinary attempt omits FPS. Verify subsequent requests pair `reports_performance` with `extensions.performance.server_fps`. Compare several steady windows against the native server FPS log at different frame caps and player loads. Include an uncapped run above 1000 FPS and confirm the receiver accepts the whole heartbeat. Allow for rounding and different window boundaries. Check that the mission update rate tracks native FPS on the target build. Keep FPS disabled on unverified targets.

Disable the switch and restart. Verify the next accepted snapshot omits both fields and clears the reading.

## Optional mod inventory

Set `capabilities.inventory` to true and restart. Verify the dedicated runtime exposes a complete `GetModInfos()` table, including the last row. Check how the runtime flags default entries and DLC. Compare eligible names against observed matches. Keep inventory disabled if the table or flags are unreliable.

Confirm no unapproved metadata leaves the host. Check two initial full attempts, unchanged references, a changed list, a failed POST followed by a full repair, and a periodic refresh at attempt 20. Test a missing receiver cache, a changed mod list, mismatched registration, pending shutdown and extended outage. Confirm status and independently enabled FPS continue. Measure frame times and memory under typical and maximum inventory sizes. The Node tests simulate engine rows and request encoding. They cannot verify native availability, serialization or cost.

## Optional mission finish

Set `capabilities.shutdown` to true and restart. Test with FPS and inventory independently enabled and disabled. On an idle mission finish after a normal POST, look for at most one final request with the same run, next sequence, fresh status, `reports_shutdown` and `extensions.shutdown.mission_finish` equal to `true`. Verify a fresh acceptance clears FPS and inventory and preserves the normal contact timeout.

Repeat with a missing or disabled switch, a pending native request, an unavailable receiver and a delayed callback. Check no pending call is cancelled to make room, no retry or backlog appears and shutdown duration remains comparable with the feature disabled. Check that any late callback is silent. Record whether the target build still exposes the mission, world and REST service during teardown. Node tests simulate these paths. They cannot establish actual final delivery or native shutdown timing.

## Run identity and ordering

Capture only the non-secret metadata of disposable test requests. Confirm the first attempted POST has a lowercase UUID v4 and sequence 1. On a test build inject a tab or a C1 control into each engine label and verify that the sample is skipped. Restore a valid non-ASCII map name. Verify the next POST keeps the same ID, advances to 2 and is accepted. Drop an attempt, then verify the next received sequence has a gap and the recovered sample is fresh. Preflight failures that send no request should consume no sequence numbers.

Restart the mission and verify a different run ID and a first sequence of 1. Neither run ID may equal the registration ID. Check that the receiver keeps the old snapshot until the new run sends a second, higher sequence. Return HTML or a nonempty JSON object with HTTP 200. Both must trigger normal failure backoff without executing actions or logging the body. Return `{}` with optional JSON whitespace and confirm normal cadence resumes. Check a valid empty object padded with more than 8,192 bytes of JSON whitespace and then append a non-whitespace token. Only the first response should succeed. The native success callback supplies the body and size only. Independently verify HTTP 200 and the JSON media type at the receiver.

## Live rollout

Run the fleet for 24 hours. Revoke one key, restart one server and interrupt and restore the service. Verify the dashboard, an update to the same Workshop item and a rollback. Keep detailed observations in private operational records.
