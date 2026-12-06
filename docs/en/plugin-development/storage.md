# Storage

Plugins read and write their own namespace through `ctx.storage`. The default file driver persists to `.qqbot/kv.json`; a memory driver is available for tests.

## 1. Interface

```ts
interface ScopedStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T = unknown>(key: string, value: T, ttlMs?: number): Promise<void>;
  delete(key: string): Promise<boolean>;
  has(key: string): Promise<boolean>;
  keys(prefix?: string): Promise<string[]>;
}
```

```ts
apply(ctx) {
  ctx.commands.register({
    name: "count",
    async run(c) {
      const current = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
      await ctx.storage.set("count", current);
      await c.reply(`Count: ${current}`);
    },
  });
}
```

## 2. Namespace

Keys are prefixed automatically:

```text
plugin:@acme/qqbot-plugin-demo:count
```

Different plugins can use the same key without conflict.

`ctx.storage.keys()` strips the namespace:

```ts
await ctx.storage.keys();        // ["count", "user:1"]
await ctx.storage.keys("user:"); // ["user:1"]
```

## 3. TTL

```ts
await ctx.storage.set("token", token, 60 * 60 * 1000);
```

- Milliseconds.
- Expired keys return `undefined`.
- The file driver cleans up on access.
- Do not rely on exact expiry timing.

## 4. Drivers

```ts
storage: {
  driver: "file",
  dir: ".qqbot",
  fileName: "kv.json",
}
```

| Driver | Description |
|---|---|
| `file` | Default, persists to `.qqbot/kv.json`, single process |
| `memory` | In-process, lost on restart, for tests |

The file driver is single-process. Multi-instance deployments need separate `.qqbot` directories or an external store (not built in yet).

## 5. Value types

The file driver serializes to JSON. Supported:

- string, number, boolean
- arrays, plain objects
- `null`

Not supported:

- `Date` (becomes a string)
- `Map` / `Set`
- `BigInt`
- `Buffer` / `Uint8Array` (converted or lost)
- circular references
- functions

Use base64 for binary:

```ts
await ctx.storage.set("avatar", buffer.toString("base64"));
const base64 = await ctx.storage.get<string>("avatar");
```

Use ISO strings for dates:

```ts
await ctx.storage.set("lastRun", new Date().toISOString());
```

## 6. Concurrency

There are no transactions or locks. Avoid concurrent read-modify-write:

```ts
// may lose updates
const n = (await ctx.storage.get<number>("count")) ?? 0;
await ctx.storage.set("count", n + 1);
```

Serialize with a promise queue:

```ts
let queue = Promise.resolve();

function increment(): Promise<number> {
  const task = queue.then(async () => {
    const n = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
    await ctx.storage.set("count", n);
    return n;
  });
  queue = task.then(() => undefined, () => undefined);
  return task;
}
```

## 7. Command context storage

`CommandContext.storage` is scoped by bot alias, not by plugin:

```ts
// plugin context
ctx.storage; // plugin:@acme/plugin:...

// command context
c.storage;   // plugin:main:...
```

Do not store plugin state in `c.storage`; different bots would see different data. Capture `ctx.storage` in a closure:

```ts
apply(ctx) {
  ctx.commands.register({
    name: "count",
    async run(c) {
      const n = ((await ctx.storage.get<number>("count")) ?? 0) + 1;
      await ctx.storage.set("count", n);
      await c.reply(String(n));
    },
  });
}
```

## 8. Sandbox storage

The sandbox uses an IPC proxy:

```ts
await ctx.storage.set("key", { hello: "world" });
const value = await ctx.storage.get("key");
```

- Reads and writes go through the host to the same namespace.
- Values use structured clone over Node IPC.
- Prefer JSON-serializable data for portability.
- Avoid high-frequency reads/writes; each call is IPC.

## 9. Cleanup

```ts
await ctx.storage.delete("key");

const keys = await ctx.storage.keys("cache:");
for (const key of keys) {
  await ctx.storage.delete(key);
}
```

`storage.flush()` runs on stop for the file driver. Do not rely on asynchronous writes in `process.on("exit")`.

## 10. Session persistence

The runtime stores SDK sessions in the same KV store:

```text
qqbot:session:<accountId>:...
```

Do not touch that prefix.

## 11. Testing

Use an in-memory implementation:

```ts
function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    async get(key: string) { return map.get(key); },
    async set(key: string, value: unknown) { map.set(key, value); },
    async delete(key: string) { return map.delete(key); },
    async has(key: string) { return map.has(key); },
    async keys(prefix = "") {
      return [...map.keys()].filter((key) => key.startsWith(prefix));
    },
  };
}
```

Or use core's `MemoryKVStore`.

## 12. Complete example: daily cache

```ts
import { definePlugin } from "@qqbot-kit/core";

interface CacheEntry {
  date: string;
  value: string;
}

export default definePlugin({
  name: "@acme/plugin-daily",
  apply(ctx) {
    ctx.commands.register({
      name: "daily",
      async run(c) {
        const today = new Date().toISOString().slice(0, 10);
        const cached = await ctx.storage.get<CacheEntry>("daily");
        if (cached?.date === today) {
          await c.reply(cached.value);
          return;
        }

        const value = `Daily quote for ${today}`;
        await ctx.storage.set("daily", { date: today, value }, 24 * 60 * 60 * 1000);
        await c.reply(value);
      },
    });
  },
});
```

Next: [Dependency injection and services](./services.md).
