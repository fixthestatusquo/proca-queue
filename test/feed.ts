// Feed saved message files to the real syncQueue, without RabbitMQ.
// rabbitmq-client is replaced by test/dummy-rabbitmq.ts (see test/tsconfig.json).
// Prints what would happen to each message: ACK, REQUEUE or DROP.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { syncQueue } from "../src/queue";
import type { SyncCallback } from "../src/types";
import { handlers } from "./dummy-rabbitmq";

let redelivered = false;
let syncerPath: string | undefined;
const paths: string[] = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--redelivered") redelivered = true;
  else if (args[i] === "--syncer") syncerPath = args[++i];
  else paths.push(args[i]);
}

// default syncer: print a summary and accept the message
const printSyncer: SyncCallback = async (msg: any) => {
  const kind = msg.schema === "proca:event:2" ? msg.eventType : `${msg.stage} ${msg.action?.actionType}`;
  console.log(`  syncer got ${msg.schema} ${kind}`);
  if (msg.targetExternalIds) console.log("  targetExternalIds:", msg.targetExternalIds);
  return true;
};

const files = (paths.length ? paths : ["test/data"]).flatMap((p) =>
  statSync(p).isDirectory()
    ? readdirSync(p)
        .sort()
        .map((f) => join(p, f))
    : [p]
);

const main = async () => {
  const syncer: SyncCallback = syncerPath
    ? (await import(pathToFileURL(resolve(syncerPath)).href)).default
    : printSyncer;

  await syncQueue("amqp://local", "local", syncer);
  const handle = handlers[0];

  for (const file of files) {
    console.log(`\n${file}`);
    const status = await handle({
      body: readFileSync(file),
      routingKey: "local",
      exchange: "local",
      redelivered,
      headers: {},
    });
    console.log(`  → ${status}`);
  }
  process.exit(0);
};

main();
