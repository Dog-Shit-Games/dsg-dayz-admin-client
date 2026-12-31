class DSGInventory
{
    protected string m_LastList;
    protected int m_Revision;
    bool repair;

    protected bool ValidName(string name)
    {
        int length = name.Length();
        if (length < 1 || length > 64)
            return false;
        string letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        string allowed = letters + " ._-";
        if (letters.IndexOf(name.Get(0)) < 0 || name.Get(length - 1) == " ")
            return false;
        for (int i = 1; i < length; i++)
        {
            if (allowed.IndexOf(name.Get(i)) < 0)
                return false;
        }
        return true;
    }

    // A void engine call cannot distinguish an unavailable table from zero
    // entries. Only report [] after observing a complete nonempty table.
    protected string Observe()
    {
        array<ref ModInfo> infos = new array<ref ModInfo>();
        g_Game.GetModInfos(infos);
        if (!infos || infos.Count() < 1 || infos.Count() > 256)
            return "";

        array<string> matches = new array<string>();
        for (int i = 0; i < infos.Count(); i++)
        {
            ModInfo info = infos[i];
            if (!info)
                return "";
            if (info.GetDefault() || info.GetIsDLC())
                continue;
            string observed = info.GetName();
            if (!ValidName(observed) || matches.Find(observed) >= 0)
                continue;
            matches.Insert(observed);
            if (matches.Count() == 32)
                break;
        }

        // ValidName excludes quotes, escapes and control characters.
        string list = "[";
        for (int j = 0; j < matches.Count(); j++)
        {
            if (j > 0)
                list += ",";
            list += "\"" + matches[j] + "\"";
        }
        return list + "]";
    }

    // Called only once the baseline and REST context are ready for this POST.
    string Include(string body, int sequence)
    {
        string list = Observe();
        if (list == "")
        {
            m_LastList = "";
            return body;
        }

        bool changed = sequence == 1 || list != m_LastList;
        if (changed)
            m_Revision = sequence;
        string payload = "{\"revision\":" + m_Revision.ToString();
        if (changed || sequence <= 2 || repair || sequence % 20 == 0)
            payload += ",\"mods\":" + list;
        string candidate = DSGExtensions.Add(body, "inventory", payload + "}");
        if (candidate == body)
            m_LastList = "";
        else
            m_LastList = list;
        return candidate;
    }
}
