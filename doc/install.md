# Install on a test server

Register each server with your HTTP or HTTPS receiver. For local tests, use the [mock receiver](testing.md) and [loopback profile](../examples/loopback.json.example).

The existing structured heartbeat and `config.json` remain compatible with baseline receivers. Optional server FPS, mod inventory and mission finish follow [contract `0.2.0-pre.5`](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/6d8cbbfab046b98666a58b97d209477b33ad05bf). Upgrade the receiver before deploying 0.2.4 with performance enabled. Older receivers can reject the entire heartbeat above 1000 FPS. Upgrade flat-only receivers before deploying a structured client. If rolling back to a flat-only receiver, restore the previous mod first.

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
| `capabilities` | Optional object with three independent switches. Each defaults to false. |
| `debug` | Defaults to false. Enables limited diagnostic messages. |

The mod uses the scheme in `api_url` and never retries HTTPS failures over HTTP. Both schemes support status and all three optional features. HTTP exposes credentials and the entire report, including mod names. Anyone on the path could read or change the report and reuse the key. We recommend verified HTTPS on public or untrusted networks. Use disposable data for DayZDiag tests.

Invalid or disabled settings stop telemetry. If capacity cannot be read, explicitly configure `maxPlayers` in the dedicated server config. The mod skips incomplete samples. Every reporter start creates a new run ID distinct from the registration ID. The receiver accepts the first run immediately. After a restart it normally confirms the new run on the second heartbeat. The first attempted POST uses sequence 1 and each attempt consumes its number even when it fails. After 2,147,483,647 attempts the reporter generates a new run ID and starts at sequence 1 again. A normal heartbeat reports the configured interval, even after a failure. At 15 seconds, a compatible dashboard marks contact lost after 45 seconds.

To test another compatible receiver, update the origin and credentials in the profile and restart. To uninstall, remove the server mod argument and revoke the credentials and delete the profile.

## Capabilities

To enable all three features, merge this object into the existing profile. Keep the existing credentials and other settings.

```json
{
  "capabilities": {
    "performance": true,
    "inventory": true,
    "shutdown": true
  }
}
```

Restart to apply changes. Missing switches default to false. Version 0.2.2 ignores the old `performance.txt`, `inventory.txt` and `shutdown.txt` files. Remove them before rolling back. Review the switches when moving a profile to a different destination. The receiver cannot change them.

## Optional server FPS

`performance` estimates average server FPS by counting mission updates between ordinary heartbeat attempts and dividing by elapsed seconds. The first attempt sets the start time and omits FPS. Retries can lengthen the measurement window. Missing updates and invalid readings omit FPS. This adds no extra HTTP requests.

## Optional mod inventory

`inventory` reports the first 32 distinct eligible names in engine order from `GetModInfos()`. This may include private mods. Default and DLC rows are excluded. Names are case-sensitive, 1 to 64 ASCII characters, starting with a letter or digit. Remaining characters may also include spaces, dots, underscores and hyphens. Names ending in a space are skipped. An empty engine table, more than 256 entries, a null row encountered during scanning or insufficient request space suppresses inventory. A valid table without matches produces an empty list.

A full list starts a revision equal to the attempt sequence on first observation, changes, resumption and a new run. For unchanged lists the reporter repeats the full list with the same revision on the first two attempts, after a failed delivery and every twentieth attempt. Other reports include only the current revision. This lets receivers repair missed lists without extra calls. If the 8 KiB limit prevents adding inventory, status and any valid FPS reading still go out.

## Optional mission finish

Set `shutdown` to true to enable this signal.

When DayZ calls `OnMissionFinish`, the reporter may attempt one last asynchronous POST using the existing run and its next sequence. It skips this attempt if a request is pending, no POST has been attempted, the sequence is exhausted, the runtime or REST service is unavailable, a fresh baseline cannot be built or the indication would exceed 8 KiB. It never cancels a pending call, starts another run, waits for delivery or retries the final POST.

The final report omits FPS and inventory to avoid those engine queries during teardown. An accepted fresh final report clears both readings. The receiver applies normal ordering and contact expiry. The indication means only that the mission finish callback ran. Delivery is uncertain. Neither its presence nor absence establishes process exit, crash or overall server health.
