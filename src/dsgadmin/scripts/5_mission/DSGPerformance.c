// Optional 0.2.0-pre.2 extension. An invalid grant must never stop status.
class DSGPerformance
{
    static bool Permitted(DSGAdminSettings settings)
    {
        string path = "$profile:DSGAdmin/performance.txt";
        if (settings.api_url.IndexOf("https://") != 0 || !FileExist(path))
            return false;

        string id = settings.client_id;
        if (id.Length() != 36)
            return false;
        string hex = "0123456789abcdef";
        for (int i = 0; i < 36; i++)
        {
            if (i == 8 || i == 13 || i == 18 || i == 23)
            {
                if (id.Get(i) != "-")
                    return false;
            }
            else if (hex.IndexOf(id.Get(i)) < 0)
                return false;
        }

        FileHandle handle = OpenFile(path, FileMode.READ);
        if (!handle)
            return false;

        string grant;
        int bytes = ReadFile(handle, grant, 1025);
        CloseFile(handle);
        if (bytes <= 0 || bytes > 1024 || bytes != grant.Length())
            return false;

        // Require both declarations exactly. No defaults, wildcards or extra lines.
        string target = settings.api_url + " " + settings.client_id;
        string expected = "accepts_performance " + target + "\nreports_performance " + target;
        grant.Replace("\r\n", "\n");
        return grant == expected || grant == expected + "\n";
    }

    static string Include(string baseline, float fps)
    {
        // Positive range test excludes NaN too. Check before rounding.
        if (!(fps >= 0 && fps <= 1000))
            return baseline;

        int whole = Math.Floor(fps);
        if (fps - whole >= 0.5)
            whole++;

        // Replace one complete compact JSON member, never a bare string value.
        // Only the integer is dynamic. Keep the original on format or budget failure.
        string original = "\"capabilities\":[\"reports_status\"]";
        string pair = "\"capabilities\":[\"reports_status\",\"reports_performance\"]";
        pair += ",\"extensions\":{\"performance\":{\"server_fps\":" + whole.ToString() + "}}";
        string candidate = baseline;
        if (candidate.Replace(original, pair) != 1 || candidate.Length() > 8192)
            return baseline;

        return candidate;
    }
}
