# Troubleshooting

Work through the layers: plugin not loaded → command not firing → message not sent → sandbox failure → publish failure.

## 1. Plugin not loaded

```bash
qqbot plugin list
qqbot plugin check
qqbot plugin doctor
```

Check:

- The plugin is in `qqbot.plugins.json`.
- It is not in `disabled` or `enabled: false`.
- The package is installed in `node_modules`.
- The local path exists.
- `qqbot.core` matches.
- The entry file exists.

| Error | Cause | Fix |
|---|---|---|
| `Plugin entry not found` | Wrong path or not built | Check `main` / `dist` |
| `Plugin X does not export a valid definePlugin object` | Wrong export | `export default definePlugin(...)` |
| `Plugin X requires @qqbot-kit/core ^0.1.0, current ...` | Version mismatch | Upgrade core or widen the range |
| `Plugin X config validation failed` | Type/missing field | Follow the zod path |
| `Command already registered` | Name collision | Rename or prefix |
| `Plugin dependency cycle` | provide/inject cycle | Break the cycle |

Search startup logs:

```bash
pnpm dev 2>&1 | grep -i plugin
```

## 2. Command not firing

### Prefix

Default `/`. If configured:

```ts
commands: { prefix: ["/", "!"] }
```

### Group mention gate

Default requires an @ mention:

```ts
middleware: {
  mention: { requireMentionInGroup: true }
}
```

For testing:

```ts
middleware: {
  mention: { requireMentionInGroup: false }
}
```

### Scope

A mismatched `scope` replies `This command only supports ...`.

### Authorization

A string return replies with that message. Check `senderId`.

### Cooldown

Replies `Too frequent`. Restart clears it.

### Other middleware

- `messageFilter`: self-echo, duplicates.
- `contentSanitizer`: rewrites content.
- `accessPolicy`: allow/deny lists.
- `concurrencyGuard`: drops when full.

Enable debug logs or inspect `ctx.stopped` / `ctx.stopReason`.

### bot:message does not fire

Expected: the command middleware stops the pipeline. Use `bot:raw` if you need command messages too.

## 3. Event not firing

### Event name

```text
bot:message
bot:interaction
bot:raw
```

### Timing

Subscribe in `apply`. Subscribing in `onReady` misses earlier events.

### Command messages

They do not emit `bot:message`.

### Multiple bots

The bus is global. Check `payload.bot.accountId` or `payload.config.alias`.

### Swallowed errors

Handler errors go to stderr:

```text
[qqbot-kit] event handler failed for bot:message: ...
```

## 4. Message not sent

| Error | Cause | Fix |
|---|---|---|
| `40034105 proactive message denied` | Group proactive permission | Use passive reply or request permission |
| `11253` | Invite-only API | Contact the platform |
| Empty `replyTarget` | Unsupported reply | Check `c.replyTarget` |
| Image failure | Bad URL/format | Use another URL or Buffer |
| File failure | Too large | Compress or chunk |
| Voice failure | Missing ffmpeg/silk | Install dependencies |
| Channel media failure | Official API limit | Send text or a link |

### Passive vs proactive

```ts
// Passive: with msgId
await bot.sendText({ scope: "group", targetId, msgId }, "reply");

// Proactive: without msgId
await bot.sendText({ scope: "group", targetId }, "notice");
```

Verify with passive replies first.

## 5. Middleware not applied

### Wrong scope

Bot scope plugins load after the middleware chain is built. Use app scope:

```json
{
  "qqbot": {
    "scope": "app"
  }
}
```

### Timing

Call `ctx.middleware.use` in `apply`, not `onReady`.

### Sandbox

```text
sandbox: middleware is not supported
```

Use a non-sandbox plugin.

## 6. Storage issues

### Not persisted

- `storage.driver` is `file`.
- `.qqbot/kv.json` is writable.
- Not using the memory driver in tests.

### `undefined`

- Key typo.
- TTL expired.
- Different plugin namespace.
- Different bot alias (`c.storage` vs `ctx.storage`).

### Lost updates

No transactions. Serialize read-modify-write with a queue.

## 7. Sandbox failures

### Runner missing

```text
sandbox runner not found; run `pnpm --filter @qqbot-kit/core build` first
```

```bash
pnpm --filter @qqbot-kit/core build
```

### Startup timeout

```text
sandbox plugin did not become ready
```

Causes: `apply` threw, missing entry, missing dependency, or init > 15s.

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

### Network denied

```text
sandbox network is disabled (declare qqbot.network)
sandbox network denied: api.example.com
```

Add the host to `qqbot.network`.

### Module blocked

```text
sandbox: network/process module blocked: node:https
```

Use `fetch` or host proxies.

### localPath rejected

```text
sandbox: localPath is not allowed; use url or buffer
```

Use `{ buffer }` or `{ url }`.

### Wrong command args

Sandbox command zod schemas run in the child. Check:

- `args` / `options` types and ranges.
- Without `args`, `c.args` is a string array.
- Validation failures are returned as command errors.

### Process exit

```text
sandbox process exited {"plugin":"...","code":null,"signal":"SIGTERM"}
```

`SIGTERM` is usually shutdown/restart. Other codes indicate a crash; check child stderr. The host stays alive but the plugin's commands fail.

## 8. Configuration issues

### Not applied

- Check the `options` key matches `definePlugin({ name })`.
- `qqbot.plugins.json` options override the same key in `qqbot.config.ts`.
- Restart after changes.

### Empty environment variable

- `.env.local` is in the project root.
- Variable name is correct.
- `${VAR:-default}` syntax is correct.

### Validation failure

Fix the zod path: wrong type, enum, or missing required field.

## 9. Test issues

| Symptom | Cause |
|---|---|
| Empty `replies` | Not registered, wrong prefix, denied |
| Event test does nothing | Wrong event name or no handler |
| Cooldown not working | New middleware per `runCommand` |
| Sandbox test timeout | Runner not built |
| `Cannot find module` | ESM/path configuration |

## 10. Publish issues

| Error | Fix |
|---|---|
| `E404` | Check package name and registry |
| `E403` | Check login, permissions, name availability |
| `EOTP` | Enter the 2FA code |
| `EPUBLISHCONFLICT` | Bump the version |
| Module missing after install | Check `files`, `main`, `exports` |

## 11. Diagnostic commands

```bash
qqbot --version
qqbot doctor
qqbot plugin list
qqbot plugin check
qqbot plugin doctor
qqbot project doctor
```

Logging:

```ts
logging: {
  level: "debug",
  format: "pretty",
}
```

Sandbox:

```bash
QQBOT_SANDBOX_DEBUG=1 pnpm dev
```

## 12. Collecting information

Include:

- qqbot-kit version.
- Node version.
- OS.
- Plugin `package.json` (redacted).
- Minimal reproduction.
- Full error log.
- Sandbox and multi-bot status.

Never share AppSecret, access tokens, or user data.

## 13. Still stuck

- Open an issue with a minimal reproduction.
- Disable other plugins to rule out conflicts.
- Try the `minimal` middleware preset.
- Try non-sandbox mode to rule out sandbox limits.
- Use `qqbot listen --raw` to confirm events arrive.

Previous: [Best practices](./best-practices.md).
