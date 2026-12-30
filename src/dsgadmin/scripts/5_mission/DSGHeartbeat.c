class DSGAuth
{
    string client_id;
    string api_key;
}

class DSGHeartbeatAgent
{
    string name = "dsg-dayz-admin-client";
    string version = "0.2.0";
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

// dsg-dayz-admin-spec 0.2.0-pre.1. Serialize only this allowlist.
class DSGHeartbeat
{
    ref DSGAuth auth = new DSGAuth();
    string instance_id;
    int sequence_number;
    ref array<string> capabilities = {"reports_status"};
    ref DSGHeartbeatAgent agent = new DSGHeartbeatAgent();
    ref DSGHeartbeatServer server = new DSGHeartbeatServer();
    ref DSGHeartbeatStatus status = new DSGHeartbeatStatus();

    // The contract counts code points but rejects C0, DEL and C1 controls.
    // Only C2 80 through C2 9F are C1 controls in a UTF-8 byte stream.
    protected bool ValidLabel(string label)
    {
        if (label.Trim() == "" || label.LengthUtf8() > 64)
            return false;

        int previous = 0;
        for (int i = 0; i < label.Length(); i++)
        {
            int octet = label.Get(i).ToAscii() & 255;
            if (octet < 32 || octet == 127)
                return false;
            if (previous == 194 && octet >= 128 && octet <= 159)
                return false;

            previous = octet;
        }
        return true;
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
