import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("rabbitmq-client", () => import("./dummy-rabbitmq"));

// queue.ts keeps its state (exiting, connection) in module globals: load a fresh copy per test
const start = async () => {
  vi.resetModules();
  const { syncQueue } = await import("../src/queue");
  // the mocked module, same copy as queue.ts got
  const dummy = (await import("rabbitmq-client")) as unknown as typeof import("./dummy-rabbitmq");
  await syncQueue("amqp://local", "local", async () => true);
  return dummy.consumers[dummy.consumers.length - 1];
};

describe("shutdown", () => {
  let exit: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    exit = vi.spyOn(process, "exit").mockImplementation((() => {}) as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("exits with 1 on a consumer error", async () => {
    const consumer = await start();

    consumer.emitError(new Error("PRECONDITION_FAILED - delivery acknowledgement timed out"));
    await vi.advanceTimersByTimeAsync(0);

    expect(exit).toHaveBeenCalledWith(1);
  });

  it("forces exit after 30s when a handler is stuck", async () => {
    const consumer = await start();
    consumer.closeWait = new Promise(() => {}); // never finishes

    consumer.emitError(new Error("channel closed"));
    await vi.advanceTimersByTimeAsync(29_000);
    expect(exit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
