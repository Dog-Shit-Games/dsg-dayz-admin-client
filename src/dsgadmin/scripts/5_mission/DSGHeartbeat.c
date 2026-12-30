class DSGAuth
{
    string client_id;
    string api_key;
}

// dsg-dayz-admin-spec 0.1.0-pre.1. Serialize this allowlist only.
class DSGHeartbeat
{
    ref DSGAuth auth = new DSGAuth();
    string server_name;
    string world_name;
    string game_version;
    string mod_version = "0.1.0";
    int player_count;
    int max_players;
    int uptime_seconds;
    int heartbeat_interval_seconds;

    bool Encode(DSGAdminSettings settings, out string json)
    {
        auth.client_id = settings.client_id;
        auth.api_key = settings.api_key;
        heartbeat_interval_seconds = settings.heartbeat_interval_seconds;
        // GetHostName is a client-side API. Keep the registration label at the backend.
        server_name = "DayZ " + auth.client_id.Substring(0, 8);
        g_Game.GetWorldName(world_name);
        g_Game.GetVersion(game_version);
        array<Man> players = new array<Man>();
        g_Game.GetPlayers(players);
        player_count = players.Count();
        max_players = g_Game.ServerConfigGetInt("maxPlayers");
        uptime_seconds = Math.Floor(g_Game.GetTickTime());

        if (max_players < 1 || max_players > 10000 || player_count > max_players || uptime_seconds < 0)
            return false;
        if (world_name.Trim() == "" || world_name.LengthUtf8() > 64 || game_version.Trim() == "" || game_version.LengthUtf8() > 64)
            return false;

        string error;
        if (!JsonFileLoader<DSGHeartbeat>.MakeData(this, json, error, false))
            return false;
        json.Replace("\"world_name\":", "\"map\":");
        return json.Length() <= 8192;
    }
}
