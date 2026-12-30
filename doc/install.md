# Install on a test server

Use an isolated DayZ test server with a trusted HTTPS receiver. **Use only the public test credentials.** DayZDiag 1.30 accepted an untrusted certificate with the wrong hostname. This build rejects all other credentials. Workshop release is blocked.

Client `0.2.0` requires a receiver for [contract `0.2.0-pre.1`](https://github.com/Dog-Shit-Games/dsg-dayz-admin-spec/tree/e0588fd6cc2fef7aca882da5b62d743cf22d4bd3). The profile is unchanged. Upgrade the receiver first. It accepts both the previous flat reports and the new structured ones during migration. An old receiver rejects structured reports. If you need to roll back, restore the previous mod before the receiver.

1. Obtain a [locally signed build](release.md). Copy its `@DSGAdmin` directory beside the dedicated server executable. Verify the package with the matching public key before deployment. Keep the signing key off the game server.
2. Add `"-serverMod=@DSGAdmin"` to the server launch command. Append `;@DSGAdmin` to an existing server mod list. Keep client mod settings unchanged. Set a different `-profiles` directory per server, writable only by the server account and trusted operators.
3. Start once. The mod creates `DSGAdmin/config.json` under that profile, with empty credentials and telemetry disabled. Existing files are preserved. Stop the server normally before editing.
4. Start the [local receiver](testing.md) and copy the [loopback test profile](../examples/loopback.json.example) to `DSGAdmin/config.json`. For a remote test receiver, change `api_url` before starting the server. Restart the server and confirm a successful check-in at your backend. Players should still be able to join without installing this mod.

## Profile

The [inactive example](../examples/config.json.example) shows all settings. Use a UTF-8 JSON object up to 8 KiB. The DayZ serializer may display false and true as 0 and 1.

| Field | Purpose |
| --- | --- |
| `enabled` | Defaults to false. Enable only after entering the other settings. |
| `api_url` | HTTPS origin with an ASCII hostname or dotted IPv4 address and optional port (1 to 65535). Examples include `https://dayz.example.org` and `https://192.168.1.25:8443`. Omit trailing slash, path, user information, query and fragment. IPv6 literals are unsupported. |
| `client_id` | Only the UUID from the public fixture. |
| `api_key` | Only the public disposable example key. Never enter a real key. |
| `heartbeat_interval_seconds` | Integer from 5 through 3600. Defaults to 15. |
| `debug` | Defaults to false. Enables limited diagnostic messages. |

Invalid or disabled settings stop telemetry. If capacity cannot be read, explicitly configure `maxPlayers` in the dedicated server config. The mod skips incomplete samples. Every reporter start creates a new run ID distinct from the registration ID. The receiver accepts the first run immediately. After a restart it normally confirms the new run on the second heartbeat. The first attempted POST uses sequence 1 and each attempt consumes its number even when it fails. After 2,147,483,647 attempts the reporter generates a new run ID and starts at sequence 1 again. A normal heartbeat reports the configured interval, even after a failure. At 15 seconds, a compatible dashboard marks contact lost after 45 seconds.

To test another compatible receiver, update `api_url` in the profile and restart. To uninstall, remove the server mod argument and delete the disposable profile.
