# Testing

Plugin testing has three layers: pure functions, command/event behavior, and sandbox integration. `@qqbot-kit/testing` provides a lightweight mock bot and command runner.

## 1. Layout

```text
test/
├─ plugin.test.ts     # export shape, config
├─ command.test.ts    # command behavior
├─ event.test.ts      # event handlers
└─ sandbox.test.ts    # sandbox integration (optional)
```

The template checks the export:

```ts
import { describe, expect, it } from "vitest";

describe("@acme/plugin-hello", () => {
  it("is a plugin", async () => {
    const mod = await import("../src/index.js");
    expect(mod.default.name).toBe("@acme/plugin-hello");
    expect(typeof mod.default.apply).toBe("function");
  });
});
```

## 2. Testing commands

### runCommand

```ts
import { CommandRegistry } from "@qqbot-kit/core";
import { runCommand } from "@qqbot-kit/testing";
import { describe, expect, it } from "vitest";
import plugin from "../src/index.js";

describe("hello", () => {
  it("replies with a greeting", async () => {
    const registry = new CommandRegistry();

    plugin.apply(
      {
        commands: registry,
        logger: console,
        storage: createMemoryStorage(),
        config: { greeting: "Hello" },
      } as never,
      { greeting: "Hello" },
    );

    const { replies } = await runCommand(registry, "/hello");
    expect(replies[0]?.content).toContain("Hello");
  });
});
```

`runCommand` creates a mock bot and message, builds the command middleware, and returns `replies`.

### Custom message

```ts
const { replies } = await runCommand(registry, "/hello", {
  message: createMessage({
    kind: "group",
    groupOpenid: "group-1",
    senderName: "Alice",
  }),
});
```

### Authorization

```ts
const { replies } = await runCommand(registry, "/secret");
expect(replies[0]?.content).toBe("Permission denied.");
```

## 3. Testing apply

Build a minimal context:

```ts
function createPluginContext(overrides: Record<string, unknown> = {}) {
  const commands = new CommandRegistry();
  const events = new EventBus();
  const storage = createMemoryStorage();
  const cleanups: Array<() => void | Promise<void>> = [];

  return {
    ctx: {
      app: {},
      container: {},
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
      config: {},
      commands,
      middleware: { use: () => undefined, list: () => [] },
      events,
      storage,
      effect: (fn: () => void | Promise<void>) => cleanups.push(fn),
      provide: () => undefined,
      resolve: async () => undefined,
      ...overrides,
    },
    commands,
    events,
    storage,
    cleanups,
  };
}
```

```ts
const { ctx, commands } = createPluginContext();
await plugin.apply(ctx as never, { greeting: "hi" });

const { replies } = await runCommand(commands, "/hello");
expect(replies[0]?.content).toContain("hi");
```

## 4. Testing events

```ts
import { EventBus } from "@qqbot-kit/core";

const events = new EventBus();
plugin.apply({ events, /* ... */ } as never, {});

await events.emit("bot:message", {
  bot: createMockBot(),
  message: createMessage({ content: "hi" }),
});
```

Assert bot calls:

```ts
const replies: MockReply[] = [];
const bot = createMockBot({ replies });

await events.emit("bot:message", {
  bot,
  message: createMessage({ content: "hi" }),
});

expect(replies[0]?.content).toBe("pong");
```

## 5. @qqbot-kit/testing API

### createMockBot

```ts
const bot = createMockBot();
await bot.sendText({ scope: "c2c", targetId: "u1" }, "hello");
```

Supports `sendText`, `sendChannelMessage`, `sendDmMessage`, `sendMarkdown`, `recallMessage`, `sendTyping`, `acknowledgeInteraction`, `openStream`, and `api.*`.

It does not support `sendImage` / `sendFile` / `sendVoice` / `sendVideo`. Extend it:

```ts
const bot = {
  ...createMockBot(),
  sendImage: vi.fn(async () => ({ id: "mock" })),
};
```

### createMessage

```ts
createMessage({
  kind: "group",
  groupOpenid: "group-1",
  senderId: "member-1",
  content: "/hello",
});
```

Default is c2c.

### createEventFactory

```ts
const factory = createEventFactory();
factory.c2c("hello");
factory.group("hello", "group-1");
factory.guild("hello", "channel-1", "guild-1");
```

### MockApi

```ts
import { MockApi } from "@qqbot-kit/testing";

const api = new MockApi();
api.on("GET", "/users/@me", () => ({ id: "bot-1" }));
api.on("POST", "/v2/users/:openid/messages", ({ body }) => ({ id: "msg-1", body }));

const me = await api.request("GET", "/users/@me");
```

### defineTestCommand

```ts
const command = defineTestCommand({
  name: "ping",
  run: () => "pong",
});
```

## 6. Config validation

```ts
it("rejects invalid config", async () => {
  const registry = new CommandRegistry();
  await expect(
    plugin.apply({ commands: registry } as never, { intervalMs: -1 }),
  ).rejects.toThrow();
});
```

If `apply` calls `configSchema.parse`, it throws; the runtime also validates before `apply`.

## 7. Cooldown

Cooldown uses real time. Use fake timers:

```ts
import { vi } from "vitest";

it("applies cooldown", async () => {
  vi.useFakeTimers();
  const first = await runCommand(registry, "/limited");
  const second = await runCommand(registry, "/limited");
  expect(first.replies).toHaveLength(1);
  expect(second.replies[0]?.content).toContain("Too frequent");
  vi.useRealTimers();
});
```

`runCommand` creates a new command middleware each time, so cooldown maps are not shared. Reuse one `createCommandMiddleware` if you need shared state.

## 8. Storage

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

For TTL, use `vi.setSystemTime` or implement expiry yourself.

## 9. Sandbox tests

Sandbox integration needs the build output and Node permission model:

```ts
import { SandboxedPlugin } from "@qqbot-kit/core/dist/sandbox/host.js";
```

This is not a public API. Prefer the e2e script:

```bash
pnpm e2e:sandbox
```

Or write a standalone Node script that constructs `SandboxedPlugin` and verifies:

- reading outside the sandbox fails.
- non-allowlisted fetch fails.
- `import("node:https")` fails.
- allowlisted fetch succeeds.

Do not start sandbox children in unit tests; they are slow and need a build.

## 10. Coverage

| Layer | Target |
|---|---|
| Pure functions | High |
| Command args/options | Every branch |
| Authorization/cooldown | At least one denial |
| Event handlers | Success + failure |
| Config validation | Valid + invalid |
| Sandbox | Separate e2e |

## 11. CI

```yaml
name: test
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm build
      - run: pnpm test
```

## 12. Common issues

| Symptom | Cause |
|---|---|
| `Cannot find module ../src/index.js` | ESM/tsconfig mismatch |
| Empty `replies` | Command not registered, wrong prefix, denied |
| Event test does nothing | Wrong event name, handler not registered |
| Cooldown test fails | New middleware each `runCommand` |
| Sandbox test times out | Runner not built |

Next: [Build and publish](./publishing.md).
