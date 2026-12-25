# ADR 0014: Idempotency keys for _payment requests_

**Status:** accepted · **Date:** 11 March 2026 · **Owners:** Payments, Platform

> A client that never got an answer cannot tell a lost request from a lost response. Both look like a timeout, and only one of them is safe to repeat.

## Context

`POST /v1/payments` charges a card through an external provider. Mobile clients retry after ten seconds without an answer. When the charge went through and only the response was lost, the retry charges the customer again.

We need retries that are safe **without asking clients to guess** and without holding a database transaction open while the provider works.

## Options

| Option                                 | Safe retries | Survives a crash | Work for clients |
| -------------------------------------- | :----------: | :--------------: | ---------------- |
| Reject equal amounts within a minute   |      no      |       yes        | none             |
| Lock per customer in Redis             |    partly    |        no        | none             |
| **Idempotency key stored in Postgres** |   **yes**    |     **yes**      | send one header  |

The first option also blocks people who really do buy the same coffee twice. The second forgets everything it knew when the lock expires.

## Decision

Clients create one key for every payment they intend to make and send it with each attempt:

```http
POST /v1/payments HTTP/1.1
Host: api.example.com
Content-Type: application/json
Idempotency-Key: "8e03978e-40d5-43e8-bc93-6894a57f9324"

{ "amount": 420, "currency": "EUR", "source": "card_7Yp2" }
```

The key is reserved **before** the provider is called. The same short transaction creates the payment as `pending`:

```sql
CREATE TABLE idempotency_key (
  merchant_id   bigint      NOT NULL,
  key           text        NOT NULL CHECK (length(key) <= 255),
  request_hash  bytea       NOT NULL,
  status_code   integer,
  response_body jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (merchant_id, key)
);

INSERT INTO idempotency_key (merchant_id, key, request_hash)
VALUES ($1, $2, $3)
ON CONFLICT DO NOTHING;
```

One inserted row means that this attempt is the first. No row means that somebody was here before:

```ts
export async function once(key: Key, body: string, charge: () => Promise<Reply>): Promise<Reply> {
  const hash = sha256(body)
  if (await reserve(key, hash)) {
    const reply = await charge()
    await store(key, reply)
    return reply
  }

  const saved = await find(key)
  if (!saved.hash.equals(hash)) return problem(422, 'This key belongs to a different request.')
  if (!saved.reply) return problem(409, 'The first attempt is still running.')
  return saved.reply
}
```

The status codes follow the IETF draft for the `Idempotency-Key` header: `400` when the key is missing, `409` while the first attempt is running, `422` when the key comes back with a different body.

### When we crash in the middle

If the service stops between `reserve` and `store`, the payment stays `pending` and retries get `409`. A recovery job picks up payments that have been pending for more than a minute and repeats the charge **with the same key**, which the provider also treats as one payment.

## Consequences

**Better**

- Any client can retry safely for 24 hours, including after a restart.
- Support can look up the reply that a client was sent by its key.

**Worse**

- One more write for every payment.
- The recovery job is now part of the payment path and needs its own alert.
- Replies are kept for 24 hours. A retry after that is a new payment.

## Rollout

- [x] Table, retention job and dashboard
- [x] Header accepted and stored, behaviour unchanged
- [x] Web checkout sends keys
- [ ] Mobile apps send keys
- [ ] Requests without a key get `400`

## Related

- [Inside an order book](order-book-matching.md), for another system that lives by replaying its input
- [Release notes for Tailrace 2.4](release-notes-2.4.md), the job queue that runs the recovery job
