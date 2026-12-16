# Proca Queue

This package provides a **robust RabbitMQ consumer** for processing Proca **action** and **event** messages with strict retry, dead-letter, and crash semantics.

For behavior details, see:

- **[docs/workflow.md](docs/workflow.md)**
- **[docs/diagram.md](docs/diagram.md)**

---

## Supported Message Types

The consumer handles **two schemas**:

### Actions

- `proca:action:2`

### Events

- `proca:event:2`

Supported events:

- `email_status`
- `campaign_updated`
- `confirm_created`

The consumer passes messages to the handler/syncer, along with message metadata (routing key, exchange, redelivery flag, headers).

---

## Usage

```ts
import { syncQueue, ActionMessage, Event } from "@proca/queue";

const handler = async (msg: ActionMessage | Event, meta: MessageMeta) => {
  console.log("Received message:", msg, "routingKey:", meta.routingKey);
  return true; // ACK
};

await syncQueue("amqps://user:pass@api.proca.app/proca_live", "your-queue-name", handler, { concurrency: 5 });
```

## Consumer API

### `syncQueue`

```ts
syncQueue(
  queueUrl: string,
  queueName: string,
  syncer: SyncCallback,
  opts?: ConsumerOpts
): Promise<{ close: () => Promise<void> }>
```

### Handler return value semantics:

| Handler result       | Effect                     |
| -------------------- | -------------------------- |
| `true`               | ACK (message removed)      |
| `false`              | NACK → retry once → DLQ    |
| throws / non-boolean | Fatal error → process exit |

---

## Configuration (`ConsumerOpts`)

```ts
type ConsumerOpts = {
  concurrency?: number; // default: 1
  prefetch?: number; // default: 2 × concurrency
  keyStore?: KeyStore; // enables PII decryption
  tag?: string; // consumer tag (defaults to hostname + package name)
  maxRetries?: number; // max retries before dropping a message (uses x-death)
};
```

---

## Runtime Metrics

The consumer tracks in-memory counters:

```ts
import { count } from "@proca/queue";

console.log(count.ack); // number of successfully processed messages
```

---

## Error & Retry Model (Summary)

- Invalid JSON → NACK → retry once → DLQ
- Unknown schema → NACK → retry once → DLQ
- Handler returns `false` → NACK → retry once → DLQ
- Handler throws or misbehaves → message to DLQ, **process exits** (code 1)
- Consumer error (channel closed, ack timeout) → **process exits** (code 1)
- Shutdown takes more than 30s → forced exit (code 1); unacked messages go back to the queue
- No infinite retries

Full details: see `workflow.md`.

---

## AMQP authentication

Use HTTP Basic Auth inlined in url to authenticate to AMQP server (eg. `amqps://username:password@example.com:1572`).

---

## Development

```bash
npm install
npm run build
npm test
```

## Testing

Everything for testing is in `test/`.

**1. Unit tests: `npm test`.** Fast, no setup. Run after every change.

**2. Saved messages: `npm run feed`.** Runs the real `syncQueue` code on the message files in `test/data/`, without RabbitMQ (`test/dummy-rabbitmq.ts` stands in for it). For each file it prints what would happen on a real queue:

- `ACK`: message handled
- `REQUEUE`: put back on the queue once
- `DROP`: already requeued, goes to dead-letter

`test/data/` has one file per kind of message: actions (deliver, confirm, opt-out, no consent, double opt-in, encrypted, with targets), events (campaign updated, confirm created, email status), an unknown schema and invalid JSON.

```bash
npm run feed                                    # all files in test/data/
npm run feed -- test/data/action-deliver.json   # only some files
npm run feed -- --redelivered                   # as if each message was already requeued once
npm run feed -- --syncer ./my-syncer.ts         # your own handler (default export)
```

**3. Live queue: `npm run test:integration`.** Connects to the production queue using the `PROCA_USERNAME`, `PROCA_PASSWORD` and `PROCA_QUEUE` environment variables, and prints the real messages. To take them from a `.env` file: `npx tsx --env-file=.env test/integration.ts`. Nothing is consumed: every message goes back on the queue. It loops until you stop it with Ctrl+C.

Before committing: `npm run lint`, `npm test`, `npm run build`.
