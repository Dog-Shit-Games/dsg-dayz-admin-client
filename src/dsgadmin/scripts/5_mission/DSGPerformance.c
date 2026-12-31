class DSGPerformance
{
    static bool Permitted(DSGAdminSettings settings)
    {
        return DSGGrant.Read(settings, "performance") != "";
    }

    static string Include(string baseline, float fps)
    {
        // Positive range test excludes NaN too. Check before rounding.
        if (!(fps >= 0 && fps <= 1000))
            return baseline;

        int whole = Math.Floor(fps);
        if (fps - whole >= 0.5)
            whole++;

        return DSGExtensions.Add(baseline, "performance", "{\"server_fps\":" + whole.ToString() + "}");
    }
}
