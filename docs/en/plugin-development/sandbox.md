# Sandbox

The sandbox runs plugins in a separate Node child process, restricts filesystem reads with the Node permission model, blocks network/process modules with an ESM hook and a CJS patch, and proxies messages, storage, and `fetch` over IPC.

## 1. Enable

### Manifest

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "sandbox": true,
    "network": ["api.example.com", "cdn.example.com"]
  }
}
```

### Project override

```ts
plugins: {
  sandbox: ["@acme/untrusted-plugin"],
}
```

The list matches package names or runtime names.

## 2. Launch

The host uses `child_process.fork`:

```text
node --permission --max-old-space-size=256 \
  --allow-fs-read=<runner> \
  --allow-fs-read=<plugin dir> \
  --allow-fs-read=<project node_modules> \
  ...
  sandbox/runner.js
```

Limits:

- Read allowlist: runner, plugin directory, project `node_modules`, core package.
- No filesystem writes.
- No child process, worker, cluster, inspector, or addon.
- 256 MB heap.
- No network permission flag (Node 24 does not have one); module blocking and the `fetch` proxy provide the boundary.

## 3. Capability matrix

| Capability | Sandbox | Notes |
|---|---|---|
| `ctx.commands.register` | Yes | Metadata registered over IPC |
| `ctx.events.on` | Yes | Prefer `bot:message` / `bot:interaction` / `bot:raw` |
| `ctx.storage` | Yes | IPC proxy |
| `ctx.logger` | Yes | Forwarded over IPC |
| `ctx.effect` | Yes | Runs in the child |
| `ctx.bot.sendText` etc. | Yes | Allowlisted proxy |
| `ctx.bot.api.*` | Yes | Proxy |
| `fetch` | Yes | Host proxy with hostname allowlist |
| `ctx.middleware.use` | No | Throws |
| `ctx.container` | No | Throws |
| `ctx.provide` / `ctx.resolve` | No | Throws |
| `inject` | No | Load fails |
| `ctx.stream()` | No | Throws |
| `ctx.bot.openStream` | No | Throws |
| `ctx.bot.getCredentials` | No | Throws |
| `localPath` media | No | Throws |
| Full `ctx.app` | No | `{ cwd }` only |
| `ctx.message.raw` | No | Dropped during serialization |

## 4. Network

`qqbot.network` is a hostname allowlist:

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["www.bing.com", "bing.com"]
  }
}
```

Matching:

- Exact: `api.example.com`.
- Subdomain: `example.com` allows `api.example.com`.
- `*` allows everything.
- Empty means no network.

`fetch` goes through the host:

```ts
const response = await fetch("https://api.example.com/data");
const data = await response.json();
```

Host limits:

- 15 second timeout.
- 30 MB response limit.
- Only `fetch`, not `http.request`.
- Methods, headers, and body are forwarded.

Denied:

```text
sandbox network denied: evil.example.com
```

## 5. Blocked modules

```text
node:net
node:http
node:https
node:tls
node:dns
node:dgram
node:http2
node:child_process
node:worker_threads
node:cluster
node:inspector
ws
jiti
undici
axios
node-fetch
got
request
superagent
@tencent-connect/qqbot-nodejs
```

ESM uses `module.registerHooks`; CJS patches `Module._load`. Both bare and `node:`-prefixed forms are blocked, as is `process.getBuiltinModule("http")`.

Framework internals are allowed:

```text
node_modules/@qqbot-kit/
node_modules/@tencent-connect/
node_modules/ws/
node_modules/jiti/
```

Plugins cannot `import("node:https")` or `require("ws")` directly.

## 6. Command arguments

The host sends positional arguments and options to the child, and the child parses them with its own zod schema:

- `args: z.object(...)`: `c.args` is the parsed object.
- `options: z.object(...)`: `c.options` is the parsed object.
- Without `args`: `c.args` is a string array.

```ts
ctx.commands.register({
  name: "sandbox-echo",
  args: z.object({ text: z.string().min(1) }),
  async run(c) {
    await c.reply(c.args.text);
  },
});
```

## 7. Messaging proxy

Supported:

```text
sendText
sendMarkdown
sendImage
sendFile
sendVoice
sendVideo
sendChannelMessage
sendDmMessage
recallMessage
sendTyping
acknowledgeInteraction
api.get / post / put / patch / delete / getToken
connectionState / ping
```

Media:

```ts
{ url: "https://..." }
{ buffer: Buffer }
{ fileData: "base64" }
```

`localPath` is rejected.

## 8. Lifecycle

```text
host forks runner
  -> sends init (path, config, network, cwd)
  -> runner loads and applies the plugin
  -> returns ready (command metadata, event names)
  -> host registers commands/events
  -> onReady request
  -> running
  -> onStop request
  -> shutdown request, runs ctx.effect cleanups
  -> SIGTERM, SIGKILL after 2 seconds
```

Exit log:

```text
sandbox process exited {"plugin":"@acme/plugin","code":null,"signal":"SIGTERM"}
```

The host stays alive, but the plugin's command requests fail.

## 9. Debugging

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

Output:

```text
[sandbox:@acme/plugin] execArgv=[...]
[sandbox] read denied: /etc/passwd
```

Child stdout/stderr is prefixed with `[sandbox:name]` in host logs.

## 10. Security boundary

The sandbox is **best-effort process isolation**, not a VM.

Reliable:

- Filesystem read allowlist.
- No writes.
- No child process, worker, addon, inspector.
- Common network modules blocked.
- `fetch` hostname allowlist.
- Heap limit.

Not covered:

- Native binaries or WASM network implementations.
- Unblocked third-party network libraries.
- Side channels or resource exhaustion.
- Node or core 0days.

For high security:

- Run as a separate OS user.
- Use a container.
- Use a network namespace/firewall.
- Install only audited plugins.

## 11. Example

```ts
import { defineCommand, definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "@acme/plugin-sandbox-weather",
  apply(ctx) {
    ctx.commands.register(
      defineCommand({
        name: "sandbox-weather",
        description: "Weather from the sandbox",
        async run(c) {
          const city = (c.args as unknown as string[])[0] ?? "Beijing";
          const response = await fetch(
            `https://api.example.com/weather?city=${encodeURIComponent(city)}`,
          );
          if (!response.ok) {
            await c.reply(`Failed: HTTP ${response.status}`);
            return;
          }
          const data = (await response.json()) as { temp: number };
          await c.reply(`${city}: ${data.temp}°C`);
        },
      }),
    );
  },
});
```

Manifest:

```json
{
  "qqbot": {
    "kind": "plugin",
    "scope": "app",
    "core": "^0.1.0",
    "sandbox": true,
    "network": ["api.example.com"]
  }
}
```

## 12. Verification

Official tests cover:

```text
read outside the sandbox: denied
non-allowlisted fetch: denied
import("node:https"): denied
require("node:https"): denied
Bing plugin downloads and sends an image: works
```

See `packages/core/test/sandbox.test.ts` and `scripts/e2e-sandbox.mjs`.

## 13. Common issues

| Symptom | Cause | Fix |
|---|---|---|
| `sandbox runner not found` | Core not built | `pnpm --filter @qqbot-kit/core build` |
| `sandbox plugin did not become ready` | `apply` threw / timeout | Check child stderr |
| `sandbox network is disabled` | No `network` declared | Add `qqbot.network` |
| `sandbox network denied` | Host not allowlisted | Add the host |
| `localPath is not allowed` | Local path media | Use Buffer or URL |
| `DI container is not available` | Container access | Use non-sandbox or storage |
| Wrong command args | zod validation failed | Check types and ranges |

Next: [Testing](./testing.md).
