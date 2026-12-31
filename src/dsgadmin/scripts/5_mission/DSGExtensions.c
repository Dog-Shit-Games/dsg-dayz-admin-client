// Pass only fixed feature names from the reporter. Invalid optional settings
// disable that feature without affecting baseline telemetry.
class DSGGrant
{
    static string Read(DSGAdminSettings settings, string feature)
    {
        string path = "$profile:DSGAdmin/" + feature + ".txt";
        int limit = 1024;
        if (feature == "inventory")
            limit = 4096;
        // The profile already validates HTTP and HTTPS. Match the complete
        // origin, including the scheme, in both declarations below.
        if (!FileExist(path))
            return "";

        string id = settings.client_id;
        if (id.Length() != 36)
            return "";
        string hex = "0123456789abcdef";
        for (int i = 0; i < 36; i++)
        {
            if (i == 8 || i == 13 || i == 18 || i == 23)
            {
                if (id.Get(i) != "-")
                    return "";
            }
            else if (hex.IndexOf(id.Get(i)) < 0)
                return "";
        }

        FileHandle handle = OpenFile(path, FileMode.READ);
        if (!handle)
            return "";

        string grant;
        int bytes = ReadFile(handle, grant, limit + 1);
        CloseFile(handle);
        if (bytes <= 0 || bytes > limit || bytes != grant.Length())
            return "";

        string target = settings.api_url + " " + id;
        string expected = "accepts_" + feature + " " + target + "\nreports_" + feature + " " + target;
        grant.Replace("\r\n", "\n");
        if (grant.IndexOf("\n\n") >= 0)
            return "";
        if (grant.Get(grant.Length() - 1) == "\n")
            grant = grant.Substring(0, grant.Length() - 1);

        if (feature == "inventory")
        {
            int start = expected.Length() + 1;
            if (grant.IndexOf(expected + "\n") != 0 || grant.Length() <= start)
                return "";
            return grant.Substring(start, grant.Length() - start);
        }

        if (grant != expected)
            return "";
        return grant;
    }
}

// Insert only locally encoded members. Keep previous pairs intact on failure.
class DSGExtensions
{
    static string Add(string body, string feature, string payload)
    {
        string capabilities = "\"capabilities\":[\"reports_status\"";
        string extensions = "\"extensions\":{";
        string member = "\"" + feature + "\":" + payload;
        string next = capabilities + ",\"reports_" + feature + "\"";
        string candidate = body;
        if (body.IndexOf(extensions) < 0)
        {
            if (candidate.Replace(capabilities + "]", next + "]," + extensions + member + "}") != 1)
                return body;
        }
        else
        {
            if (candidate.Replace(capabilities, next) != 1)
                return body;
            if (candidate.Replace(extensions, extensions + member + ",") != 1)
                return body;
        }
        if (candidate.Length() > 8192)
            return body;
        return candidate;
    }
}
