class DSGAuth
{
    string client_id;
    string api_key;
}

class DSGHeartbeatAgent
{
    string name = "dsg-dayz-admin-client";
    string version = "0.2.2";
}

class DSGHeartbeatServer
{
    string name;
    string game_version;
    string world_name;
    int max_players;
}

class DSGHeartbeatStatus
{
    int uptime_seconds;
    int player_count;
    int heartbeat_interval_seconds;
}

// dsg-dayz-admin-spec 0.2.0-pre.4. Serialize only this allowlist.
class DSGHeartbeat
{
    ref DSGAuth auth = new DSGAuth();
    string instance_id;
    int sequence_number;
    ref array<string> capabilities = {"reports_status"};
    ref DSGHeartbeatAgent agent = new DSGHeartbeatAgent();
    ref DSGHeartbeatServer server = new DSGHeartbeatServer();
    ref DSGHeartbeatStatus status = new DSGHeartbeatStatus();

    // Check the same nonblank and control rules as the OpenAPI labels.
    // Only the first three UTF-8 bytes can be relevant for these characters.
    protected bool ValidLabel(string label)
    {
        int length = label.LengthUtf8();
        if (length < 1 || length > 64)
            return false;

        bool visible = false;
        for (int i = 0; i < length; i++)
        {
            string symbol = label.SubstringUtf8(i, 1);
            int code = symbol.Get(0).ToAscii() & 255;
            if (symbol.Length() == 2)
                code = ((code & 31) << 6) | (symbol.Get(1).ToAscii() & 63);
            else if (symbol.Length() == 3)
                code = ((code & 15) << 12) | ((symbol.Get(1).ToAscii() & 63) << 6) | (symbol.Get(2).ToAscii() & 63);

            if (code < 32 || (code >= 127 && code <= 159))
                return false;
            if (code == 32 || code == 160 || code == 0x1680 || (code >= 0x2000 && code <= 0x200A))
                continue;
            if (code == 0x2028 || code == 0x2029 || code == 0x202F || code == 0x205F || code == 0x3000 || code == 0xFEFF)
                continue;
            visible = true;
        }
        return visible;
    }

    bool Encode(DSGAdminSettings settings, string instanceId, int sequenceNumber, out string json)
    {
        auth.client_id = settings.client_id;
        auth.api_key = settings.api_key;
        instance_id = instanceId;
        sequence_number = sequenceNumber;

        // GetHostName is client-side. Keep the registration label at the backend.
        server.name = "DayZ Server";
        g_Game.GetWorldName(server.world_name);
        g_Game.GetVersion(server.game_version);
        server.max_players = g_Game.ServerConfigGetInt("maxPlayers");

        array<Man> players = new array<Man>();
        g_Game.GetPlayers(players);
        status.player_count = players.Count();
        status.uptime_seconds = Math.Floor(g_Game.GetTickTime());
        status.heartbeat_interval_seconds = settings.heartbeat_interval_seconds;

        if (server.max_players < 1 || server.max_players > 10000 || status.player_count > server.max_players || status.uptime_seconds < 0)
            return false;
        if (!ValidLabel(server.world_name) || !ValidLabel(server.game_version))
            return false;

        string error;
        if (!JsonFileLoader<DSGHeartbeat>.MakeData(this, json, error, false))
            return false;

        // "map" is a type name in Enforce. Rename only the serialized key.
        json.Replace("\"world_name\":", "\"map\":");
        return json.Length() <= 8192;
    }
}
