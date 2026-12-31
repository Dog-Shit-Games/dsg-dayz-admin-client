class DSGCapabilities
{
    bool performance = false;
    bool inventory = false;
    bool shutdown = false;
}

class DSGAdminSettings
{
    bool enabled = false;
    string api_url;
    string client_id;
    string api_key;
    int heartbeat_interval_seconds = 15;
    bool debugLog = false;
    ref DSGCapabilities capabilities = new DSGCapabilities();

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

        if (client_id.Trim() == "" || api_key.Trim() == "")
            return false;

        string prefix = "https://";
        if (api_url.IndexOf("http://") == 0)
            prefix = "http://";

        int start = prefix.Length();
        int size = api_url.Length();
        if (api_url.IndexOf(prefix) != 0 || size <= start)
            return false;

        int hostEnd = api_url.IndexOfFrom(start, ":");
        if (hostEnd < 0)
            hostEnd = size;
        if (hostEnd == start || hostEnd - start > 253)
            return false;

        // Validate each DNS label. All-numeric hosts must be dotted IPv4.
        string letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
        string digits = "0123456789";
        int labelStart = start;
        int labels = 0;
        bool numericHost = true;
        bool validIPv4 = true;
        for (int i = start; i <= hostEnd; i++)
        {
            string symbol = ".";
            if (i < hostEnd)
                symbol = api_url.Get(i);
            if (symbol == ".")
            {
                int width = i - labelStart;
                if (width < 1 || width > 63)
                    return false;
                if (api_url.Get(i - 1) == "-")
                    return false;
                if (numericHost && validIPv4)
                {
                    string octet = api_url.Substring(labelStart, width);
                    if (width > 3 || (width > 1 && octet.Get(0) == "0") || octet.ToInt() > 255)
                        validIPv4 = false;
                }
                labels++;
                labelStart = i + 1;
            }
            else if (digits.IndexOf(symbol) < 0)
            {
                if (letters.IndexOf(symbol) < 0 && (symbol != "-" || i == labelStart))
                    return false;
                numericHost = false;
            }
        }
        if (numericHost && (!validIPv4 || labels != 4))
            return false;

        if (hostEnd == size)
            return true;
        int portSize = size - hostEnd - 1;
        if (portSize < 1 || portSize > 5)
            return false;

        string port = api_url.Substring(hostEnd + 1, portSize);
        int portNumber = port.ToInt();
        return portNumber > 0 && portNumber <= 65535 && portNumber.ToString() == port;
    }
}
