// Keep retries independent of the configured interval sent in each payload.
class DSGBackoff
{
    int failures = 0;

    int DelayMs(bool success, int interval, int jitterPercent)
    {
        if (success)
        {
            failures = 0;
            return interval * 1000;
        }

        if (failures < 6)
            failures++;

        int delay = interval;
        for (int i = 0; i < failures && delay < 300; i++)
        {
            delay *= 2;
        }

        if (delay > 300 && interval < 300)
            delay = 300;
        return delay * (1000 + 10 * jitterPercent);
    }
}
