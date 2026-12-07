# Usage Guide

This guide covers installation, bot binding, project scaffolding, messaging, event debugging, groups, guilds, plugins, and troubleshooting.

## 1. Requirements

| Dependency | Requirement |
|---|---|
| Node.js | >= 22.12 |
| pnpm | Recommended |
| OS | Linux / macOS / Windows (WSL) |
| Bot | Created on the QQ Open Platform |
| Events | WebSocket enabled |

Optional: `ffmpeg` for voice, `git` for project management, Docker/systemd for deployment.

```bash
node --version
pnpm --version
qqbot doctor
```

## 2. Install the CLI

```bash
pnpm add -g @qqbot-kit/cli@latest
qqbot --version
```

Without installing:

```bash
pnpm dlx @qqbot-kit/cli@latest --help
```

Update:

```bash
pnpm add -g @qqbot-kit/cli@latest
```

Global options:

```text
--json / --quiet / --verbose / --debug / --no-color
--cwd <dir> / --config <path> / --bot <alias> / --sandbox
```

## 3. Bind a bot

The platform has no bot-creation API. Create the bot in the QQ Open Platform console first, then bind its AppID/AppSecret.

### QR binding

```bash
qqbot bot bind --alias main
```

Optional providers:

```bash
qqbot bot bind --provider connector --alias main
qqbot bot bind --provider manual --alias main
```

`connector` requires `@tencent-connect/qqbot-connector`.

### Manual add

```bash
qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

Avoid `--app-secret`; it appears in process arguments.

```bash
read -rs SECRET
printf '%s' "$SECRET" | qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

### Inspect

```bash
qqbot bot list
qqbot bot show main
qqbot bot show main --show-secret
qqbot bot use main
```

### Verify

```bash
qqbot bot verify
qqbot bot verify --ws
qqbot bot status
qqbot bot me
qqbot bot guilds
```

### Share / token

```bash
qqbot bot share --callback-data hello
qqbot bot token
qqbot bot token --show-token
```

### Remove

```bash
qqbot bot remove main --yes
```

### Export / import

```bash
qqbot bot export main --with-secrets --file bots.enc
qqbot bot export --all --with-secrets --file all.enc
qqbot bot import --file bots.enc
```

AES-256-GCM with a passphrase. Without `--with-secrets`, only metadata is exported.

### Credential store

```text
~/.config/qqbot/bots.json
```

Directory `0700`, file `0600`, atomic writes, lock file.

## 4. Create a project

```bash
qqbot templates list
qqbot create my-bot --template basic --bot main
cd my-bot
qqbot project link main
pnpm dev
```

| Template | Purpose |
|---|---|
| `basic` | WebSocket + standard middleware + `/ping` |
| `agent` | C2C streaming + group fallback + LLM adapter |
| `minimal` | Raw official SDK |
| `js` | JavaScript ESM |
| `plugin` | Plugin package |

Webhook is not supported.

### Init in place

```bash
mkdir my-bot && cd my-bot
qqbot init --template basic
```

### Layout

```text
my-bot/
├─ qqbot.config.ts
├─ qqbot.plugins.json
├─ qqbot.lock.json
├─ src/
│  ├─ index.ts
│  ├─ commands/
│  ├─ plugins/
│  └─ middleware/
├─ test/
├─ .env.example
├─ .env.local
└─ package.json
```

### Commands

```bash
qqbot dev
qqbot build
qqbot start
qqbot test
qqbot lint
```

### Project management

```bash
qqbot project info
qqbot project doctor
qqbot project clean
qqbot project clean --all
qqbot project link main
qqbot project link main --export-env
qqbot project unlink
qqbot project upgrade --latest
qqbot project graph --format mermaid
qqbot project eject
```

### Generate code

```bash
qqbot project add command help
qqbot project add middleware timing
qqbot project add event welcome
qqbot project add service weather
qqbot project add plugin my-plugin
qqbot project add deploy docker
qqbot project add deploy systemd
```

## 5. Messages

### Targets

```text
c2c:<openid>
group:<group_openid>
channel:<channel_id>
dm:<guild_id>
```

### Proactive vs passive

- `--msg-id` or `--event-id`: passive reply.
- Neither: proactive message.

```bash
qqbot msg send --target c2c:<openid> --content "hello"
qqbot msg send --target group:<group_openid> --content "received" --msg-id <id>
```

Limits:

- Passive replies have a window and count limit.
- Proactive messages have quotas and user settings.
- Group proactive messages may return `40034105`.

### Text / Markdown / card

```bash
qqbot msg send --target c2c:<openid> --type text --content "hello"
qqbot msg send --target c2c:<openid> --type markdown --markdown "# Title"
qqbot msg send --target c2c:<openid> --type card --card '{"type":"tuwen","title":"Title"}'
```

Read Markdown from a file with command substitution:

```bash
qqbot msg send --target c2c:<openid> --type markdown --markdown "$(cat answer.md)"
```

### Ark / Embed

```bash
qqbot msg send --target group:<group_openid> --type ark --ark '{"type":23,"kv":[]}'
qqbot msg send --target group:<group_openid> --type embed --embed '{"title":"Title"}'
```

### Media by file_info

```bash
qqbot msg send --target c2c:<openid> --type media --media '{"file_uuid":"..."}'
```

Prefer `qqbot media`.

### Streaming

```bash
qqbot msg stream --target c2c:<openid> --msg-id <id> --file answer.md
```

C2C only, minimum 300 ms throttle.

### Recall / typing / raw

```bash
qqbot msg recall --target c2c:<openid> --message-id <id>
qqbot msg typing --target c2c:<openid> --duration 30
qqbot msg raw --target group:<group_openid> --file body.json
```

### Keyboard / reference

```bash
qqbot msg send --target c2c:<openid> --type text --content "Choose" \
  --keyboard '{"content":{"rows":[]}}'

qqbot msg send --target group:<group_openid> --content "Reply" \
  --msg-id <id> --reference <id>
```

## 6. Media

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media upload --target group:<group_openid> --type file --file report.pdf
qqbot media upload --target c2c:<openid> --type image --url https://example.com/a.png
```

```bash
qqbot media send --target group:<group_openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "See attached"
qqbot media send --target group:<group_openid> --type image --file cat.jpg --msg-id <id>
```

Files over 5 MB are chunk-uploaded by the SDK.

## 7. Event debugging

```bash
qqbot listen
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
qqbot listen --ndjson
qqbot listen --raw
qqbot listen --once
qqbot listen --timeout 30
qqbot listen --save events.ndjson
```

Events go to stdout; logs go to stderr.

```bash
qqbot listen --ndjson | jq -c 'select(.type=="C2C_MESSAGE_CREATE")'
```

Webhook is not supported; `--transport webhook` fails.

## 8. Menus, panels, interactions

```bash
qqbot menu get
qqbot menu set --file menu.json
qqbot menu clear --yes
qqbot menu export --file menu.json
```

```bash
qqbot panel list --scope c2c --all
qqbot panel get <panel_id>
qqbot panel create --file panel.json
qqbot panel update <panel_id> --file panel.json
qqbot panel delete <panel_id> --yes
qqbot panel target <panel_id> --op add --users <openid>
qqbot panel target <panel_id> --op del --users <openid>
```

```bash
qqbot interaction ack <interaction_id> --code 0
```

## 9. Groups

```bash
qqbot group info <group_openid>
qqbot group state <group_openid>
qqbot group members <group_openid> --all
qqbot group member <group_openid> <member_openid>
qqbot group remove-members <group_openid> --members <openid>
```

### Join requests

```bash
qqbot group join-requests <group_openid> --all
qqbot group approve <group_openid> <member_openid> --join-request-id <id>
qqbot group approve <group_openid> <member_openid> --join-request-id <id> --decline --reason "Full"
qqbot group approve <group_openid> <member_openid> --join-request-id <id> --blacklist
```

### Join strategy

```bash
qqbot group join-strategy list
qqbot group join-strategy create --file strategy.json
qqbot group join-strategy update <strategy_id> --file strategy.json
qqbot group join-strategy delete <strategy_id>
qqbot group join-strategy execute <strategy_id>
qqbot group join-strategy whitelist <strategy_id> --file whitelist.json
```

### Blacklist / mute

```bash
qqbot group blacklist list <group_openid>
qqbot group blacklist add <group_openid> --members <openid>
qqbot group blacklist remove <group_openid> --members <openid>

qqbot group mute get <group_openid>
qqbot group mute set <group_openid> --member <openid> --until 2026-12-31T23:59:59+08:00
qqbot group mute clear <group_openid> --member <openid>
```

Some group APIs require an invite-only allowlist (`11253`).

## 10. Guilds

```bash
qqbot guild list
qqbot guild info <guild_id>
qqbot guild channels <guild_id>
qqbot guild channel <channel_id>
qqbot guild channel-admin create <guild_id> --name announcements --type 0
qqbot guild channel-admin update <channel_id> --file channel.json
qqbot guild channel-admin delete <channel_id>
```

## 11. Users

```bash
qqbot user info <openid>
```

## 12. Raw API

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api GET /users/@me --query foo=bar
```

## 13. Plugins

```bash
qqbot plugin add @qqbot-kit/plugin-admin --yes
qqbot plugin add @qqbot-kit/plugin-health --yes
qqbot plugin add @qqbot-kit/plugin-scheduler --yes
qqbot plugin add @qqbot-kit/plugin-bing-image --yes

qqbot plugin list
qqbot plugin check
qqbot plugin doctor
qqbot plugin update
qqbot plugin lock
qqbot plugin search bing
qqbot plugin disable @qqbot-kit/plugin-health
qqbot plugin enable @qqbot-kit/plugin-health
qqbot plugin remove @qqbot-kit/plugin-health
```

### Official plugins

| Plugin | Purpose |
|---|---|
| `plugin-admin` | Admin commands |
| `plugin-health` | `/healthz`, `/readyz`, `/metrics` |
| `plugin-scheduler` | Cron messages |
| `plugin-bing-image` | `/image` daily Bing wallpaper |
| `plugin-fun` | Entertainment toolbox |
| `plugin-lab` | Plugin capability lab (test) |
| `plugin-lab-sandbox` | Sandbox lab (test) |

### Scheduler

```bash
qqbot scheduler add --name daily --cron "0 9 * * *" --target c2c:<openid> --content "Good morning"
qqbot scheduler list
qqbot scheduler enable daily
qqbot scheduler disable daily
qqbot scheduler run daily
qqbot scheduler validate
qqbot scheduler remove daily
```

Restart after changes.

## 14. Configuration

```text
CLI flags > env > .env.local / .env > qqbot.config.* > credential store > defaults
```

Common variables:

```bash
QQBOT_APP_ID=
QQBOT_APP_SECRET=
QQBOT_BOT_ALIAS=main
QQBOT_SANDBOX=false
```

See [Configuration](./configuration.md).

## 15. Deployment

```bash
qqbot project add deploy docker
qqbot project add deploy systemd
```

Production:

```bash
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=production pnpm start
```

See [Deployment](./deployment.md).

## 16. Troubleshooting

| Symptom | Check |
|---|---|
| `Bot alias not found` | `qqbot bot list` / `qqbot bot bind` |
| `No bot credentials` | Config, env, credential store |
| `11253` | Invite-only API |
| `40034105` | Group proactive permission |
| Webhook error | Use WebSocket |
| Voice failure | ffmpeg / silk-wasm / mpg123-decoder |
| Group messages ignored | Mention gate, group mode, intents, permissions |
| Command silent | Prefix, scope, authorize, cooldown, middleware |
| Image fails | URL, format, size, permission |
| Config ignored | Restart, key names |

## 17. Best practices

- Keep credentials in env or the store.
- Never commit `.env.local`, `.qqbot/`, `dist/`, or `node_modules/`.
- Use `logging.format: "json"` in production.
- Commit `qqbot.lock.json`.
- Sandbox untrusted plugins.
- Verify passive replies before proactive group messages.
- Compress large files.
- Run `qqbot doctor` and `qqbot plugin doctor` regularly.

## 18. Related

- [CLI reference](./cli.md)
- [Configuration](./configuration.md)
- [Runtime API](./runtime.md)
- [Plugins](./plugins.md)
- [Plugin development](./plugin-development/README.md)
- [Deployment](./deployment.md)
- [API coverage](./api-coverage.md)
