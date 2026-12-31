# Install on a test server

Register each server with your HTTP or HTTPS receiver. For local tests, use the [mock receiver](testing.md) and [loopback profile](../examples/loopback.json.example).

The existing structured heartbeat and `config.json` remain compatible with baseline receivers. Optional server FPS, approved mod inventory and mission finish follow [contract `0.2.0-pre.3`](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/f40f9c00fce002756c9e2d514f3272d016848252). Upgrade flat-only receivers before deploying a structured client. If rolling back to a flat-only receiver, restore the previous mod first.

1. Obtain a [locally signed build](release.md). Copy its `@DSGAdmin` directory beside the dedicated server executable. Verify the package with the matching public key before deployment. Keep the signing key off the game server.
2. Add `"-serverMod=@DSGAdmin"` to the server launch command. Append `;@DSGAdmin` to an existing server mod list. Keep client mod settings unchanged. Set a different `-profiles` directory per server, writable only by the server account and trusted operators.
3. Start once. The mod creates `DSGAdmin/config.json` under that profile, with empty credentials and telemetry disabled. Existing files are preserved. Stop the server normally before editing.
4. Set `api_url`, `client_id` and `api_key` in the profile. Set `enabled` to true, restart and confirm a check-in at your backend. Players can join without installing this mod.

## Profile

The [inactive example](../examples/config.json.example) shows all settings. Use a UTF-8 JSON object up to 8 KiB. The DayZ serializer may display false and true as 0 and 1.

| Field | Purpose |
| --- | --- |
| `enabled` | Defaults to false. Enable only after entering the other settings. |
| `api_url` | HTTP or HTTPS origin with an ASCII hostname or dotted IPv4 address and optional port (1 to 65535). Examples include `https://dayz.example.org` and `http://192.168.1.25:8080`. Omit trailing slash, path, user information, query and fragment. IPv6 literals are unsupported. |
| `client_id` | Registration UUID issued by your receiver. |
| `api_key` | Secret issued for this server. Keep it out of the mod package and version control. |
| `heartbeat_interval_seconds` | Integer from 5 through 3600. Defaults to 15. |
| `debug` | Defaults to false. Enables limited diagnostic messages. |

The mod uses the scheme in `api_url` and never retries HTTPS failures over HTTP. Both schemes support status and all three optional features. HTTP exposes credentials and the entire report, including approved mod names. Anyone on the path could read or change the report and reuse the key. We recommend verified HTTPS on public or untrusted networks. Use disposable data for DayZDiag tests.

Invalid or disabled settings stop telemetry. If capacity cannot be read, explicitly configure `maxPlayers` in the dedicated server config. The mod skips incomplete samples. Every reporter start creates a new run ID distinct from the registration ID. The receiver accepts the first run immediately. After a restart it normally confirms the new run on the second heartbeat. The first attempted POST uses sequence 1 and each attempt consumes its number even when it fails. After 2,147,483,647 attempts the reporter generates a new run ID and starts at sequence 1 again. A normal heartbeat reports the configured interval, even after a failure. At 15 seconds, a compatible dashboard marks contact lost after 45 seconds.

To test another compatible receiver, update the origin and credentials in the profile and restart. To uninstall, remove the server mod argument and revoke the credentials and delete the profile.

## Match each optional grant

**Before upgrading**, review `performance.txt`, `inventory.txt` and `shutdown.txt`. Matching HTTP declarations ignored by earlier builds can become active on restart. Remove any file without current approval.

Use the exact `api_url` from the profile on both lines of each grant. For example, a disposable HTTP mock on port 8080 can provision FPS with these two lines after receiver and operator approval.

```text
accepts_performance http://127.0.0.1:8080 11111111-1111-4111-8111-111111111111
reports_performance http://127.0.0.1:8080 11111111-1111-4111-8111-111111111111
```

Apply the same rule to inventory and mission finish. A change of scheme alone requires fresh approval, even at the same host and port. Remove all old grants before replacing a profile. Changing just the key leaves local declarations in effect.

## Optional server FPS

Leave `$profile:DSGAdmin/performance.txt` absent to omit FPS. A successful heartbeat never grants permission.

1. Obtain explicit `accepts_performance` provisioning from the receiver for your exact HTTP or HTTPS origin and registration. Confirm the receiver has enabled acceptance. Record this declaration on the first line of `performance.txt` beside `config.json`.
2. To consent as the operator, add the second line beginning with `reports_performance`. Follow the [loopback example](../examples/performance.txt.example). Each line contains the directive, the exact `api_url` and the lowercase `client_id` UUID separated by single spaces. Use UTF-8 without a BOM, LF or CRLF, at most 1 KiB. Never put the API key in this file.
3. Restart the reporter. A missing, unreadable, conflicting or mismatched declaration leaves status reporting unchanged. Obtain a new agreement when switching origin or registration. Remove the old file before switching.

Remove the file to withdraw locally. Only enabled reporters recheck it before each sample. Once the check fails, FPS stays off until the next restart. An in-flight request may finish. The response carries no policy changes, so withdraw locally if the receiver tells you it has revoked permission.

The dedicated server samples `g_Game.GetLastFPS()` once while building each permitted report. Finite values from 0 through 1000 are rounded to the nearest integer with halves up. Invalid readings and pairs that cannot fit the 8 KiB request are omitted. Zero is a reading. Missing data means unknown. Validate the measurement on your target server before relying on it.

## Optional mod inventory

Leave `$profile:DSGAdmin/inventory.txt` absent to disable inventory. FPS settings grant no inventory permission. Use disposable data until you have verified the runtime and transport.

1. Obtain explicit `accepts_inventory` provisioning for the exact HTTP or HTTPS origin and registration. Follow the [inventory example](../examples/inventory.txt.example). Record receiver acceptance on line one and your own `reports_inventory` opt-in on line two. Use the exact `api_url` and lowercase `client_id` on both lines. Never include a key.
2. Add one `mod ` line per approved name. Use 1–32 distinct, case-sensitive names of 1–64 ASCII characters. Start with a letter or digit. Remaining characters may also include spaces, dots, underscores and hyphens. Avoid trailing spaces. Save at most 4 KiB as UTF-8 without a BOM, with LF or CRLF and no blank lines.
3. Restart the reporter. Remove the file to withdraw. A missing, unreadable, mismatched or changed grant or allowlist stops inventory before the next sample until restart. Replace the agreement when switching origin or registration. A pending request may finish.

The client reads `GetModInfos()` on each enrolled attempt. It skips entries marked default or DLC and matches `GetName()` exactly in allowlist order. A name indicates a reported match only. It cannot establish active gameplay behavior, installation completeness or ownership. The client omits inventory on an empty engine table, more than 256 rows, a null entry, an unnamed eligible row or insufficient request space. A valid table with no approved matches produces `mods: []`. The receiver treats a fresh omission as unknown.

A full list starts a revision equal to the attempt sequence on first observation, changes, resumption and a new run. For unchanged lists the reporter repeats the full list with the same revision on the first two attempts, after a failed delivery and every twentieth attempt. Other reports include only the current revision. This lets receivers repair missed lists without extra calls. If the 8 KiB limit prevents adding inventory, status and any valid FPS reading still go out.

## Optional mission finish

Leave `$profile:DSGAdmin/shutdown.txt` absent to disable this feature. Obtain independent `accepts_shutdown` provisioning from the receiver for the exact HTTP or HTTPS origin and registration. Record that declaration and your own `reports_shutdown` consent on separate lines as in the [loopback example](../examples/shutdown.txt.example). Use the exact `api_url` and lowercase `client_id` on both lines. Save as UTF-8 without a BOM, LF or CRLF, up to 1 KiB. Never include the API key.

Restart to enable. The file must match both at startup and at mission finish. Remove it before mission finish to withdraw. Obtain fresh consent after any change of origin or registration. No response can grant permission.

When DayZ calls `OnMissionFinish`, the reporter may attempt one last asynchronous POST using the existing run and its next sequence. It skips this attempt if a request is pending, no POST has been attempted, the sequence is exhausted, the runtime or REST service is unavailable, a fresh baseline cannot be built or the indication would exceed 8 KiB. It never cancels a pending call, starts another run, waits for delivery or retries the final POST.

The final report omits FPS and inventory to avoid those engine queries during teardown. An accepted fresh final report clears both readings. The receiver applies normal ordering and contact expiry. The indication means only that the mission finish callback ran. Delivery is uncertain. Neither its presence nor absence establishes process exit, crash or overall server health.
