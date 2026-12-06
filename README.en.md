# qqbot-kit

A third-party framework and CLI for QQ official bots, built on
[`@tencent-connect/qqbot-nodejs`](https://github.com/tencent-connect/qqbot-nodejs)
and the QQ Open Platform API v2.

> Not affiliated with Tencent. QQ is a trademark of Tencent.

[中文 README](./README.md) · [Documentation](./docs/en/README.md)

Current version: **0.1.2**

## Features

- CLI-first scaffolding and project management.
- Full API coverage: messages, streaming, media, interactions, menus, panels, groups, guilds, raw API.
- Plugin system: npm packages and local directories, lockfile, search, install confirmation.
- Plugin sandbox: child process, Node permission model, IPC proxy, fetch hostname allowlist.
- Credential management: QR binding, manual add, AES-256-GCM encrypted export/import.
- Runtime: config, DI, lifecycle, commands, middleware presets, storage, logging, multi-bot.
- Scheduler CLI and official plugins: admin, health, scheduler, Bing image.
- No TUI: tables, `--json`, NDJSON event debugging.
- WebSocket transport. Webhook is not supported yet.

## Packages

| Package | Description |
|---|---|
| `@qqbot-kit/cli` | CLI, command `qqbot` |
| `@qqbot-kit/core` | Runtime framework |
| `@qqbot-kit/testing` | Testing utilities |
| `@qqbot-kit/plugin-admin` | Admin commands |
| `@qqbot-kit/plugin-health` | Health and metrics |
| `@qqbot-kit/plugin-scheduler` | Cron messages |
| `@qqbot-kit/plugin-bing-image` | `/image` daily Bing wallpaper |
| `create-qqbot-kit` | `pnpm create qqbot-kit` |

## Quick start

```bash
pnpm add -g @qqbot-kit/cli@0.1.2
qqbot bot bind --alias main
qqbot create my-bot --template basic --bot main
cd my-bot
qqbot project link main
pnpm dev
```

Send `/ping` to the bot in QQ. A `pong` reply means the pipeline works.

## Documentation

- [Usage](./docs/en/usage.md)
- [CLI reference](./docs/en/cli.md)
- [Configuration](./docs/en/configuration.md)
- [Runtime API](./docs/en/runtime.md)
- [Plugins](./docs/en/plugins.md)
- [Plugin development](./docs/en/plugin-development/README.md)
- [Deployment](./docs/en/deployment.md)
- [Sandbox](./docs/en/sandbox.md)
- [API coverage](./docs/en/api-coverage.md)

## Development

```bash
pnpm install
pnpm build
pnpm test
pnpm cli --help
```

## License

MIT
