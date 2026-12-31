class DSGInventory
{
    protected ref array<string> m_Approved = new array<string>();
    protected string m_Grant;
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

    bool Configure(DSGAdminSettings settings)
    {
        m_Grant = DSGGrant.Read(settings, "inventory");
        if (m_Grant == "")
            return false;

        array<string> lines = new array<string>();
        m_Grant.Split("\n", lines);
        if (lines.Count() < 1 || lines.Count() > 32)
            return false;
        for (int i = 0; i < lines.Count(); i++)
        {
            string line = lines[i];
            if (line.Length() <= 4 || line.IndexOf("mod ") != 0)
                return false;
            string name = line.Substring(4, line.Length() - 4);
            if (!ValidName(name) || m_Approved.Find(name) >= 0)
                return false;
            m_Approved.Insert(name);
        }
        return true;
    }

    bool Permitted(DSGAdminSettings settings)
    {
        return m_Grant == DSGGrant.Read(settings, "inventory");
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
            if (observed == "")
                return "";
            if (observed.Length() <= 64 && m_Approved.Find(observed) >= 0 && matches.Find(observed) < 0)
                matches.Insert(observed);
        }

        // Emit only validated allowlist entries, in stable operator order.
        string list = "[";
        for (int j = 0; j < m_Approved.Count(); j++)
        {
            string approved = m_Approved[j];
            if (matches.Find(approved) < 0)
                continue;
            if (list != "[")
                list += ",";
            list += "\"" + approved + "\"";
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
