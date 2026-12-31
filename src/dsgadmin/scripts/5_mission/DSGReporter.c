class DSGPost : RestCallback
{
    // Weak reference. A callback arriving after shutdown has no work to do.
    DSGReporter owner;

    // The request limit does not apply to JSON whitespace in a response.
    // Keep temporary strings small and stop at the first invalid token.
    protected bool IsAcknowledgment(string body)
    {
        if (body == "{}")
            return true;

        string tokens = "";
        int offset = 0;
        int length = body.Length();
        while (offset < length)
        {
            int count = length - offset;
            if (count > 1024)
                count = 1024;

            string part = body.Substring(offset, count);
            offset += count;
            part.Replace(" ", "");
            part.Replace("\t", "");
            part.Replace("\r", "");
            part.Replace("\n", "");
            tokens += part;
            if (tokens != "" && tokens != "{" && tokens != "{}")
                return false;
        }
        return tokens == "{}";
    }

    override void OnSuccess(string data, int dataSize)
    {
        if (owner)
            owner.Complete(this, IsAcknowledgment(data));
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
    protected string m_InstanceId;
    protected int m_LastSequence = 0;
    protected bool m_PerformanceEnabled;
    protected ref DSGInventory m_Inventory;
    protected bool m_ShutdownEnabled;
    // One stateless callback survives the reporter. It never has an owner.
    protected static ref DSGPost s_FinishCallback;

    // Local correlation only. The ID is public and never used for authorization.
    protected string NewInstanceId()
    {
        string hex = "0123456789abcdef";
        string id = "";
        for (int i = 0; i < 32; i++)
        {
            if (i == 8 || i == 12 || i == 16 || i == 20)
                id += "-";

            if (i == 12)
                id += "4";
            else if (i == 16)
                id += hex.Get(Math.RandomInt(8, 12));
            else
                id += hex.Get(Math.RandomInt(0, 16));
        }
        return id;
    }

    protected bool BeginRun()
    {
        string nextId = NewInstanceId();
        if (nextId == m_Settings.client_id || nextId == m_InstanceId)
        {
            Warn("[DSGAdmin] Cannot start a distinct run. Retrying later.");
            Schedule(false);
            return false;
        }
        m_InstanceId = nextId;
        m_LastSequence = 0;
        return true;
    }

    void Start()
    {
        m_Settings = DSGAdminSettings.Load();
        if (!m_Settings)
            return;

        m_PerformanceEnabled = DSGPerformance.Permitted(m_Settings);
        m_ShutdownEnabled = DSGGrant.Read(m_Settings, "shutdown") != "";
        m_Inventory = new DSGInventory();
        if (!m_Inventory.Configure(m_Settings))
            m_Inventory = null;
        if (m_Settings.debugLog)
            Print("[DSGAdmin] Starting asynchronous telemetry.");
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(this.Send, 1000, false);
    }

    void Stop()
    {
        ScriptCallQueue queue;
        if (g_Game)
            queue = g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM);
        if (queue)
        {
            queue.Remove(this.Send);
            queue.Remove(this.CheckTimeout);
            if (m_ShutdownEnabled && m_Settings && !m_Pending)
            {
                m_ShutdownEnabled = false;
                TryMissionFinish();
            }
        }
        if (m_Pending)
            m_Pending.owner = null;
        m_Pending = null;
        m_Settings = null;
        m_Inventory = null;
    }

    protected void TryMissionFinish()
    {
        // Never start or roll over a run, initialize REST or schedule a retry.
        if (m_InstanceId == "" || m_LastSequence < 1 || m_LastSequence >= 2147483647)
            return;
        if (!g_Game || !g_Game.GetMission() || !g_Game.GetWorld())
            return;
        if (DSGGrant.Read(m_Settings, "shutdown") == "")
            return;
        RestApi api = GetRestApi();
        if (!api)
            return;
        RestContext context = api.GetRestContext(m_Settings.api_url + "/api/v1/");
        if (!context)
            return;

        // Sample only baseline status during teardown. A missing or oversized
        // indication must not turn into an extra baseline-only request.
        string body;
        DSGHeartbeat sample = new DSGHeartbeat();
        if (!sample.Encode(m_Settings, m_InstanceId, m_LastSequence + 1, body))
            return;
        string finalBody = DSGExtensions.Add(body, "shutdown", "{\"mission_finish\":true}");
        if (finalBody == body)
            return;
        if (!s_FinishCallback)
            s_FinishCallback = new DSGPost();
        Submit(context, s_FinishCallback, finalBody);
    }

    void Send()
    {
        if (!m_Settings || m_Pending || !g_Game)
            return;

        // Start a new run before any addition could overflow a signed integer.
        if (m_InstanceId == "" || m_LastSequence >= 2147483647)
        {
            if (!BeginRun())
                return;
        }

        string body;
        DSGHeartbeat sample = new DSGHeartbeat();
        if (!sample.Encode(m_Settings, m_InstanceId, m_LastSequence + 1, body))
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

        // Only enrolled servers recheck grants. Withdrawal lasts until restart.
        if (m_PerformanceEnabled)
        {
            m_PerformanceEnabled = DSGPerformance.Permitted(m_Settings);
            if (m_PerformanceEnabled)
                body = DSGPerformance.Include(body, g_Game.GetLastFPS());
        }
        if (m_Inventory)
        {
            if (m_Inventory.Permitted(m_Settings))
                body = m_Inventory.Include(body, m_LastSequence + 1);
            else
                m_Inventory = null;
        }

        DSGPost request = new DSGPost();
        request.owner = this;
        m_Pending = request;
        g_Game.GetCallQueue(CALL_CATEGORY_SYSTEM).CallLater(this.CheckTimeout, 30000, false);
        int state = Submit(context, request, body);
        if (state >= ERestResultState.EREST_ERROR || state < 0)
            Complete(request, false);
    }

    protected int Submit(RestContext context, DSGPost request, string body)
    {
        context.SetHeader("application/json");
        // Consume the sequence exactly once, including synchronous errors.
        m_LastSequence++;
        return context.POST(request, "heartbeat", body);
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
        if (m_Inventory)
            m_Inventory.repair = !success;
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
