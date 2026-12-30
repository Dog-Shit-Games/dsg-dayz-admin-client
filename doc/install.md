# Install on a test server

Register each server with your HTTP or HTTPS receiver. For local tests, use the [mock receiver](testing.md) and [loopback profile](../examples/loopback.json.example).

Client `0.2.0` requires a receiver for [contract `0.2.0-pre.1`](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/e0588fd6cc2fef7aca882da5b62d743cf22d4bd3). The profile is unchanged. Upgrade the receiver first. It accepts both the previous flat reports and the new structured ones during migration. An old receiver rejects structured reports. If you need to roll back, restore the previous mod before the receiver.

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
