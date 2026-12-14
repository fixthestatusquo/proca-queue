// Stand-in for rabbitmq-client, so test/feed.ts can run the real syncQueue without a server.
// Only what src/queue.ts uses. The consumer callback is kept in `handlers`.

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
  on(_event: string, _listener: (err: any) => void) {}
  async close() {}
}

export class Connection {
  constructor(readonly url: string) {}
  on(_event: string, _listener: (err: any) => void) {}
  createConsumer(_opts: unknown, handler: Handler) {
    handlers.push(handler);
    return new DummyConsumer();
  }
  async close() {}
}
