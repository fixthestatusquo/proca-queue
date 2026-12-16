// Stand-in for rabbitmq-client, so test/feed.ts can run the real syncQueue without a server.
// Only what src/queue.ts uses. The consumer callback is kept in `handlers`, the consumer in `consumers`.

export enum ConsumerStatus {
  ACK = "ACK",
  DROP = "DROP",
  REQUEUE = "REQUEUE",
}

export type AsyncMessage = {
  body: Buffer;
  routingKey: string;
  exchange: string;
  redelivered: boolean;
  headers?: Record<string, any>;
};

export type Consumer = DummyConsumer;
type Handler = (message: AsyncMessage) => Promise<ConsumerStatus | undefined>;

export const handlers: Handler[] = [];

class DummyConsumer {
  stats = { initialMessageCount: 0 };
  errorListeners: ((err: any) => void)[] = [];
  closeWait: Promise<void> = Promise.resolve(); // set a never-resolving promise to simulate a stuck handler
  on(event: string, listener: (err: any) => void) {
    if (event === "error") this.errorListeners.push(listener);
  }
  emitError(err: any) {
    for (const l of this.errorListeners) l(err);
  }
  async close() {
    await this.closeWait;
  }
}

export const consumers: DummyConsumer[] = [];

export class Connection {
  constructor(readonly url: string) {}
  on(_event: string, _listener: (err: any) => void) {}
  createConsumer(_opts: unknown, handler: Handler) {
    handlers.push(handler);
    const c = new DummyConsumer();
    consumers.push(c);
    return c;
  }
  async close() {}
}
