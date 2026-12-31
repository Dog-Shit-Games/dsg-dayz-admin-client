class DSGPerformance
{
    protected int m_Frames;
    protected float m_Start = -1;

    void CountFrame()
    {
        // Saturate even if a native request never completes.
        if (m_Frames < 2147483647)
            m_Frames++;
    }

    string Sample(string baseline, float now)
    {
        // The first ordinary report establishes a boundary after mission startup.
        float start = m_Start;
        int frames = m_Frames;
        m_Start = now;
        m_Frames = 0;
        if (start < 0 || now <= start || frames == 0 || frames == 2147483647)
            return baseline;

        return Include(baseline, frames / (now - start));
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
