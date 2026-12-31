# Install on a test server

Register each server with your HTTP or HTTPS receiver. For local tests, use the [mock receiver](testing.md) and [loopback profile](../examples/loopback.json.example).

The existing structured heartbeat and `config.json` remain compatible with baseline receivers. Optional server FPS follows [contract `0.2.0-pre.2`](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/a09a78a45dedb50db1b836e0110e7f5dec7344f4). Upgrade flat-only receivers before deploying a structured client. If rolling back to a flat-only receiver, restore the previous mod first.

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

The mod uses the scheme in `api_url` and never retries HTTPS failures over HTTP. The published contract specifies HTTPS. Plain HTTP is a client option for receivers that explicitly support it and exposes credentials and telemetry to anyone who can observe the connection.

Invalid or disabled settings stop telemetry. If capacity cannot be read, explicitly configure `maxPlayers` in the dedicated server config. The mod skips incomplete samples. Every reporter start creates a new run ID distinct from the registration ID. The receiver accepts the first run immediately. After a restart it normally confirms the new run on the second heartbeat. The first attempted POST uses sequence 1 and each attempt consumes its number even when it fails. After 2,147,483,647 attempts the reporter generates a new run ID and starts at sequence 1 again. A normal heartbeat reports the configured interval, even after a failure. At 15 seconds, a compatible dashboard marks contact lost after 45 seconds.

To test another compatible receiver, update the origin and credentials in the profile and restart. To uninstall, remove the server mod argument and revoke the credentials and delete the profile.

## Optional server FPS

Leave `$profile:DSGAdmin/performance.txt` absent for status only. Use disposable test data while DayZ certificate, hostname and redirect behavior remain unverified. A successful heartbeat never grants permission.

1. Obtain explicit `accepts_performance` provisioning from the receiver for your exact HTTPS origin and registration. Confirm the receiver has enabled acceptance. Record this declaration on the first line of `performance.txt` beside `config.json`.
2. To consent as the operator, add the second line beginning with `reports_performance`. Follow the [loopback example](../examples/performance.txt.example). Each line contains the directive, the exact `api_url` and the lowercase `client_id` UUID separated by single spaces. Use UTF-8 without a BOM, LF or CRLF, at most 1 KiB. Never put the API key in this file.
3. Restart the reporter. A missing, unreadable, conflicting or mismatched declaration, or an HTTP origin, leaves status reporting unchanged. Obtain a new agreement when switching origin or registration. Remove the old file before switching.

Remove the file to withdraw locally. Only enabled reporters recheck it before each sample. Once the check fails, FPS stays off until the next restart. An in-flight request may finish. The response carries no policy changes, so withdraw locally if the receiver tells you it has revoked permission.

The dedicated server samples `g_Game.GetLastFPS()` once while building each permitted report. Finite values from 0 through 1000 are rounded to the nearest integer with halves up. Invalid readings and pairs that cannot fit the 8 KiB request are omitted. Zero is a reading. Missing data means unknown. Validate the measurement on your target server before relying on it.
