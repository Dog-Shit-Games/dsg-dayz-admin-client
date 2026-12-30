class DSGPost : RestCallback
{
    // Weak reference. A callback arriving after shutdown has no work to do.
    DSGReporter owner;

    override void OnSuccess(string data, int dataSize)
    {
        if (owner)
            owner.Complete(this, true);
    }

    override void OnError(int errorCode)
    {
        if (owner)
            owner.Complete(this, false);
    }

    override void OnTimeout()
    {
        if (owner)
            owner.Complete(this, false);
    }
}

class DSGReporter : Managed
{
    protected ref DSGAdminSettings m_Settings;
    protected ref DSGBackoff m_Backoff = new DSGBackoff();
    protected ref DSGPost m_Pending;
    protected float m_NextLog = 0;

    void Start()
    {
        m_Settings = DSGAdminSettings.Load();
        if (!m_Settings)
            return;

        if (m_Settings.debugLog)
            Print("[DSGAdmin] Starting asynchronous telemetry.");
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(this.Send, 1000, false);
    }

    void Stop()
    {
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).Remove(this.Send);
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).Remove(this.CheckTimeout);
        if (m_Pending)
            m_Pending.owner = null;
        m_Pending = null;
        m_Settings = null;
    }

    void Send()
    {
        if (!m_Settings || m_Pending || !g_Game)
            return;

        string body;
        DSGHeartbeat sample = new DSGHeartbeat();
        if (!sample.Encode(m_Settings, body))
        {
            Schedule(false);
            return;
        }

        RestApi api = GetRestApi();
        if (!api)
            api = CreateRestApi();

        // DayZ owns the REST service and its native connect/read timeouts.
        // Never change global options, reset shared contexts or enable REST logging.
        RestContext context;
        if (api)
            context = api.GetRestContext(m_Settings.api_url + "/api/v1/");

        if (!context)
        {
            Schedule(false);
            return;
        }

        DSGPost request = new DSGPost();
        request.owner = this;
        m_Pending = request;
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(this.CheckTimeout, 30000, false);
        context.SetHeader("application/json");
        int state = context.POST(request, "heartbeat", body);
        if (state >= ERestResultState.EREST_ERROR || state < 0)
            Complete(request, false);
    }

    void CheckTimeout()
    {
        // If the engine loses a callback, accumulating more native requests
        // would risk the game server. A late callback resumes scheduling.
        if (m_Pending)
            Warn("[DSGAdmin] Waiting for native HTTP completion. New calls paused.");
    }

    void Complete(DSGPost request, bool success)
    {
        if (!g_Game || !m_Settings || m_Pending != request)
            return;

        request.owner = null;
        m_Pending = null;
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).Remove(this.CheckTimeout);
        Schedule(success);
    }

    protected void Schedule(bool success)
    {
        if (!success)
            Warn("[DSGAdmin] Cannot send heartbeat. Backing off.");
        else if (m_Settings.debugLog && m_Backoff.failures > 0)
            Warn("[DSGAdmin] Heartbeats resumed.");

        int delay = m_Backoff.DelayMs(success, m_Settings.heartbeat_interval_seconds, Math.RandomInt(0, 11));
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(this.Send, delay, false);
    }

    protected void Warn(string message)
    {
        float now = g_Game.GetTickTime();
        if (now >= m_NextLog)
        {
            Print(message);
            m_NextLog = now + 3600;
        }
    }
}

modded class MissionServer
{
    protected ref DSGReporter m_DSGReporter;

    override void OnMissionStart()
    {
        super.OnMissionStart();
        if (g_Game.IsDedicatedServer() && !m_DSGReporter)
        {
            m_DSGReporter = new DSGReporter();
            m_DSGReporter.Start();
        }
    }

    override void OnMissionFinish()
    {
        if (m_DSGReporter)
            m_DSGReporter.Stop();
        m_DSGReporter = null;
        super.OnMissionFinish();
    }
}
