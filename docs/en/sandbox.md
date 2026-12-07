# Sandbox

The sandbox runs plugins in a separate Node child process, restricting filesystem reads, process capabilities, and network access. It is for plugins whose code is not fully trusted.

This is an overview. See [Plugin development: sandbox](./plugin-development/sandbox.md) for the full capability matrix, debugging, and limits.

## 1. Purpose

- Plugins should not read bot credentials.
- Plugins should not read arbitrary files.
- Plugins should not spawn child processes.
- Plugins should not bypass the `fetch` allowlist.

It is not a VM or an absolute security boundary.

## 2. Enable

### Manifest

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

### Project override

```ts
plugins: {
  sandbox: ["@acme/untrusted-plugin"],
}
```

Without `sandbox`, the plugin runs in-process with full Node capabilities.

## 3. Architecture

```text
host process
  ├─ load manifest and config
  ├─ fork sandbox/runner.js
  │    ├─ --permission
  │    ├─ --max-old-space-size=256
  │    ├─ --allow-fs-read=...
  │    ├─ ESM resolve hook
  │    ├─ CJS Module._load patch
  │    └─ plugin apply
  ├─ IPC:
  │    ├─ command registration/invocation
  │    ├─ event forwarding
  │    ├─ storage
  │    ├─ logs
  │    ├─ bot method proxy
  │    └─ fetch proxy
  └─ host stays alive
```

A plugin crash does not take down the host.

## 4. Filesystem

Read allowlist:

- runner file and directory
- plugin directory
- plugin package root
- project `node_modules`
- core and SDK packages

Blocked:

- writes
- arbitrary reads outside the allowlist
- child process, worker, cluster, inspector, addon

Put plugin resources inside the plugin directory.

## 5. Network

```json
{
  "qqbot": {
    "sandbox": true,
    "network": ["www.bing.com", "bing.com"]
  }
}
```

Matching:

- exact host
- subdomain of an allowed host
- `*` allows all
- empty denies all

`fetch` is proxied by the host:

- 15 second timeout
- 30 MB response limit
- only `fetch`

Blocked modules (both bare and `node:`-prefixed forms):

```text
net / http / https / tls / dns / dgram / http2
child_process / worker_threads / cluster / inspector
ws / jiti / undici / axios / node-fetch / got / request / superagent
@tencent-connect/qqbot-nodejs
```

ESM uses a resolve hook; CJS patches `Module._load`; `process.getBuiltinModule("http")` is also rejected.

## 6. Capabilities

| Capability | Sandbox |
|---|---|
| Commands | Yes |
| Events | Yes (three bot events recommended) |
| Storage | Yes (IPC) |
| Logs | Yes (IPC) |
| `ctx.effect` | Yes |
| Text/Markdown/media | Yes (proxy) |
| `bot.api.*` | Yes (proxy) |
| `fetch` | Yes (allowlist) |
| Middleware | No |
| DI / services | No |
| `inject` | No |
| Streaming | No |
| `localPath` media | No |
| Full `ctx.app` | No |
| `ctx.message.raw` | No |

## 7. Limits

- Sandbox command zod schemas run in the child. With `args`, `c.args` is the parsed object; without it, a string array.
- No middleware.
- No `provide` / `resolve` / `inject`.
- No `ctx.stream()` or `bot.openStream`.
- No `{ localPath }`.
- `ctx.app` only has `{ cwd }`.

## 8. Security boundary

Reliable:

- filesystem read allowlist
- no writes
- no child process/worker/addon
- common network modules blocked
- `fetch` allowlist
- heap limit

Not covered:

- native binaries or WASM network implementations
- unblocked third-party network libraries
- side channels or resource exhaustion
- Node/core 0days

For high security: separate OS user, container, network namespace/firewall, audited plugins only.

## 9. Debugging

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

Output:

```text
[sandbox:@acme/plugin] execArgv=[...]
[sandbox] read denied: /etc/passwd
```

Child stdout/stderr is prefixed with `[sandbox:name]`.

## 10. Verification

```text
read outside the sandbox: denied
non-allowlisted fetch: denied
import("node:https"): denied
require("node:https"): denied
Bing plugin downloads and sends an image: works
```

See `packages/core/test/sandbox.test.ts` and `scripts/e2e-sandbox.mjs`.

## 11. Common issues

| Symptom | Cause | Fix |
|---|---|---|
| `sandbox runner not found` | Core not built | `pnpm --filter @qqbot-kit/core build` |
| `did not become ready` | `apply` threw / timeout | Check child stderr |
| `network is disabled` | No `network` | Add `qqbot.network` |
| `network denied` | Host not allowlisted | Add the host |
| `localPath is not allowed` | Local path media | Use Buffer/URL |
| `DI container is not available` | Container access | Use non-sandbox or storage |
| Wrong args | zod validation failed | Check types and ranges |

## 12. Related

- [Plugin development: sandbox](./plugin-development/sandbox.md)
- [Plugin development: messaging](./plugin-development/messaging.md)
- [Plugin development: testing](./plugin-development/testing.md)
- [Deployment security](./deployment.md#10-security)
- [Plugins](./plugins.md)
