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
