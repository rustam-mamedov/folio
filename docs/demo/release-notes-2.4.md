# Tailrace 2.4: _quieter_ queues

> Tailrace is a job queue that lives in your Postgres database. This release makes idle workers cheap, shows why a job is waiting, and removes the last reason to run a separate scheduler.

**Upgrade time:** a few minutes, no downtime · **Needs:** Postgres 14 or newer

## Highlights

### Workers sleep until there is work

Idle workers used to ask for jobs every 200 ms. They now wait on `LISTEN` and wake up when a job is committed. A slow poll every 30 seconds remains as a safety net, because notifications are not delivered to a worker that is offline.

Taking a job still uses one short query, and workers still never wait for each other:

```sql
UPDATE tailrace.job
SET state = 'running', attempts = attempts + 1, locked_until = now() + interval '5 minutes'
WHERE id = (
  SELECT id
  FROM tailrace.job
  WHERE state = 'ready' AND run_at <= now()
  ORDER BY priority DESC, run_at
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING *;
```

### Schedules are part of the queue

```yaml
# tailrace.yaml
queues:
  default: { workers: 8 }
  reports: { workers: 2, timeout: 15m }

schedules:
  - job: SendWeeklyDigest
    cron: '0 7 * * MON'
    timezone: Europe/Lisbon
    queue: reports
```

Every process may read the same file. A unique index on the job and its planned time makes sure that each run is queued once, however many copies of your service are awake.

### See what a job is waiting for

```console
$ tailrace explain 48213
Job 48213  ResizeImage  queue=default
  state     retrying since 14:02:11
  attempts  2 of 5, last error: connection reset by peer
  waiting   retry in 38 s (backoff 2^2 × 15 s)
```

## Breaking changes

| Before                     | Now                       | Why                                     |
| -------------------------- | ------------------------- | --------------------------------------- |
| `pollInterval`             | `fallbackPollInterval`    | polling is no longer the main mechanism |
| `job.retry(false)`         | `throw new Discard()`     | a return value was easy to forget       |
| jobs time out after 1 hour | jobs time out after 5 min | stuck jobs were noticed far too late    |

```diff
 const worker = new Worker({
   queue: 'default',
-  pollInterval: 200,
+  timeout: '15m',
 })
```

## Upgrading

1. Read the breaking changes above, the new timeout above all.
2. Run the migration. It adds two columns and builds its index concurrently, so jobs keep flowing.
3. Restart the workers in any order. Versions 2.3 and 2.4 can share a queue.

```bash
docker pull registry.example.com/tailrace:2.4
tailrace migrate --dry-run   # prints the SQL and stops
tailrace migrate
```

## Fixes

- A job that finished exactly at its timeout is no longer run twice.
- `cron` expressions that fall into a daylight saving change run once, not twice or never.
- The dashboard shows times in the time zone of the browser.
- Cancelling a running job releases its lock at once.

## Before you deploy

- [ ] No job needs more than five minutes, or it sets its own `timeout`
- [ ] Connection poolers in transaction mode are bypassed for `LISTEN`
- [ ] The old scheduler is switched off after the first planned run
