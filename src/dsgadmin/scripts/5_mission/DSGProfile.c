class DSGAdminSettings
{
    bool enabled = false;
    string api_url;
    string client_id;
    string api_key;
    int heartbeat_interval_seconds = 15;
    bool debugLog = false;

    static DSGAdminSettings Load()
    {
        string directory = "$profile:DSGAdmin";
        string path = directory + "/config.json";
        DSGAdminSettings settings = new DSGAdminSettings();
        string error;
        if (!FileExist(path))
        {
            if (!FileExist(directory))
                MakeDirectory(directory);

            if (WriteDefault(path, settings))
                Print("[DSGAdmin] Created inactive profile. Configure it and restart.");
            else
                Print("[DSGAdmin] Cannot create profile. Telemetry disabled.");

            return null;
        }

        // Bound file reads. Parser errors can contain fragments of credentials.
        FileHandle handle = OpenFile(path, FileMode.READ);
        if (!handle)
        {
            Print("[DSGAdmin] Cannot read profile. Telemetry disabled.");
            return null;
        }

        string json;
        ReadFile(handle, json, 8193);
        CloseFile(handle);
        if (json.Length() > 8192)
        {
            Print("[DSGAdmin] Profile too large. Telemetry disabled.");
            return null;
        }
        // "debug" is reserved by Enforce. Only rewrite a JSON property name,
        // never a matching value such as a disposable key named "debug".
        int index = json.IndexOf("\"debug\"");
        while (index >= 0)
        {
            int after = index + 7;
            string tail = json.Substring(after, json.Length() - after);
            string trimmed = tail.Trim();
            if (trimmed.IndexOf(":") == 0)
            {
                json = json.Substring(0, index) + "\"debugLog\"" + tail;
                break;
            }
            index = json.IndexOfFrom(after, "\"debug\"");
        }
        if (!JsonFileLoader<DSGAdminSettings>.LoadData(json, settings, error))
        {
            Print("[DSGAdmin] Invalid profile JSON or size. Telemetry disabled.");
            return null;
        }
        if (!settings || !settings.enabled)
            return null;

        if (!settings.Valid())
        {
            Print("[DSGAdmin] Invalid settings. Telemetry disabled.");
            return null;
        }
        return settings;
    }

    static bool WriteDefault(string path, DSGAdminSettings settings)
    {
        string json;
        string error;
        if (!JsonFileLoader<DSGAdminSettings>.MakeData(settings, json, error))
            return false;

        json.Replace("\"debugLog\"", "\"debug\"");
        FileHandle writer = OpenFile(path, FileMode.WRITE);
        if (!writer)
            return false;

        FPrint(writer, json);
        CloseFile(writer);
        return true;
    }

    bool Valid()
    {
        if (heartbeat_interval_seconds < 5 || heartbeat_interval_seconds > 3600)
            return false;

        // PA-05 safety gate. DayZDiag 1.30 sent credentials to an untrusted
        // TLS peer. Only the public fixture on literal loopback may be used.
        if (client_id != "11111111-1111-4111-8111-111111111111")
            return false;
        if (api_key != "example-only-do-not-use-in-production")
            return false;

        string origin = "https://127.0.0.1";
        if (api_url == origin)
            return true;

        string prefix = origin + ":";
        int size = api_url.Length() - prefix.Length();
        if (api_url.IndexOf(prefix) != 0 || size < 1 || size > 5)
            return false;

        string port = api_url.Substring(prefix.Length(), size);
        int portNumber = port.ToInt();
        return portNumber > 0 && portNumber <= 65535 && portNumber.ToString() == port;
    }
}
