# CLI Reference

`qqbot` covers credentials, projects, messages, media, events, menus, panels, groups, guilds, plugins, scheduler, and deployment.

## 1. Global options

```bash
qqbot [options] <command>
```

| Option | Description |
|---|---|
| `-V, --version` | Version |
| `--bot <alias>` | Bot alias |
| `--config <path>` | Config path |
| `--cwd <dir>` | Working directory |
| `--json` | JSON output |
| `--quiet` | Less output |
| `--verbose` | Verbose logs |
| `--debug` | Debug logs and stack |
| `--no-color` | Disable color |
| `--sandbox` | QQ sandbox environment |

```bash
qqbot --bot main msg send --target c2c:<openid> --content "hello"
qqbot --json plugin list
qqbot --cwd ./my-bot project doctor
```

## 2. Output and exit codes

Success:

```json
{ "ok": true, "data": {} }
```

Failure:

```json
{
  "ok": false,
  "error": {
    "code": "API",
    "message": "HTTP 400 · biz 11253",
    "httpStatus": 400,
    "bizCode": 11253,
    "path": "/v2/groups/..."
  }
}
```

| Code | Meaning |
|---|---|
| `0` | Success |
| `1` | General |
| `2` | Usage |
| `3` | Auth |
| `4` | API |
| `5` | Network |
| `6` | Not found |
| `7` | Conflict |

## 3. bot

### bind

```bash
qqbot bot bind --alias main
qqbot bot bind --provider builtin --alias main
qqbot bot bind --provider connector --alias main
```

Options: `--provider auto|builtin|connector`, `--alias`, `--source`, `--timeout`, `--no-qr`, `--sandbox`, `--no-verify`, `--make-default`.

### add

```bash
qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

Options: `--app-id`, `--app-secret`, `--app-secret-stdin`, `--alias`, `--sandbox`, `--no-verify`, `--make-default`.

### list / use / show / remove

```bash
qqbot bot list
qqbot bot use main
qqbot bot show main --show-secret
qqbot bot remove main --yes
```

### verify / status

```bash
qqbot bot verify
qqbot bot verify --ws
qqbot bot status --timeout 20000
```

### me / guilds / share / token

```bash
qqbot bot me
qqbot bot guilds
qqbot bot share --callback-data hello
qqbot bot token --show-token
```

### export / import

```bash
qqbot bot export main --with-secrets --file bots.enc
qqbot bot export --all --with-secrets --file all.enc
qqbot bot import --file bots.enc
```

Options: `--file`, `--all`, `--with-secrets`, `--passphrase`, `--yes`, `--make-default`.

## 4. create / init / templates

```bash
qqbot create my-bot --template basic --bot main
qqbot create my-bot --template agent --pm pnpm
qqbot create my-bot --template minimal --no-install --no-git
qqbot init ./my-bot --template basic
qqbot templates list
```

`create` options: `--template`, `--dir`, `--pm`, `--bot`, `--description`, `--no-install`, `--no-git`, `--force`, `--local`.

Templates: `basic`, `agent`, `minimal`, `js`, `plugin`.

## 5. project

```bash
qqbot project list
qqbot project list ~/Project
qqbot project info
qqbot project doctor
qqbot project link main
qqbot project link main --export-env
qqbot project unlink
qqbot project clean
qqbot project clean --all
qqbot project upgrade --latest
qqbot project upgrade --dry-run
qqbot project graph --format mermaid
qqbot project graph --format dot
qqbot project graph --format json
qqbot project eject
qqbot project eject --force
```

Generate code:

```bash
qqbot project add command help
qqbot project add middleware timing
qqbot project add event welcome
qqbot project add service weather
qqbot project add plugin my-plugin
qqbot project add deploy docker
qqbot project add deploy systemd
```

## 6. dev / start / build / test / lint

```bash
qqbot dev
qqbot build
qqbot start
qqbot test
qqbot lint
```

## 7. msg

### send

```bash
qqbot msg send --target c2c:<openid> --content "hello"
qqbot msg send --target group:<group_openid> --content "received" --msg-id <id>
qqbot msg send --target channel:<channel_id> --content "hello"
qqbot msg send --target dm:<guild_id> --content "hello"
```

| Option | Description |
|---|---|
| `--target` | `c2c:` / `group:` / `channel:` / `dm:` |
| `--type` | `text` / `markdown` / `ark` / `embed` / `media` / `card` / `input-notify` |
| `--content` | Text |
| `--markdown` | Markdown |
| `--media` | file_info JSON |
| `--card` / `--ark` / `--embed` | Structured message JSON |
| `--keyboard` / `--keyboard-file` | Inline keyboard |
| `--file` | Full request body JSON |
| `--msg-id` / `--event-id` | Passive reply |
| `--msg-seq` | Message sequence |
| `--wakeup` | Interaction recall |
| `--reference` | Quoted message ID |
| `--dry-run` | Print only |

### stream

```bash
qqbot msg stream --target c2c:<openid> --msg-id <id> --content "full text"
qqbot msg stream --target c2c:<openid> --msg-id <id> --file answer.md
qqbot msg stream --target c2c:<openid> --msg-id <id> --stdin
```

Options: `--chunk-size` (20), `--interval` (300), `--dry-run`. C2C only.

### recall / typing / raw

```bash
qqbot msg recall --target c2c:<openid> --message-id <id>
qqbot msg typing --target c2c:<openid> --duration 30
qqbot msg raw --target group:<group_openid> --file body.json
```

## 8. media

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media upload --target group:<group_openid> --type file --file report.pdf
qqbot media upload --target c2c:<openid> --type image --url https://example.com/a.png
qqbot media upload --target c2c:<openid> --type image --base64 <data>
```

`upload` options: `--target`, `--type`, `--file`, `--url`, `--base64`, `--file-name`, `--no-send`, `--progress`.

```bash
qqbot media send --target group:<group_openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "See attached"
qqbot media send --target group:<group_openid> --type image --file cat.jpg --msg-id <id>
```

## 9. interaction

```bash
qqbot interaction ack <interaction_id> --code 0
```

Codes: `0` success, `1` fail, `2` frequent, `3` duplicate, `4` no permission, `5` admin only.

## 10. menu

```bash
qqbot menu get
qqbot menu set --file menu.json
qqbot menu set --items '[{"name":"Help","type":"click","key":"help"}]'
qqbot menu clear --yes
qqbot menu export --file menu.json
```

C2C global menu only.

## 11. panel

```bash
qqbot panel list --scope c2c --all
qqbot panel get <panel_id>
qqbot panel create --file panel.json
qqbot panel update <panel_id> --file panel.json
qqbot panel delete <panel_id> --yes
qqbot panel target <panel_id> --op add --users <openid>
qqbot panel target <panel_id> --op del --users <openid>
qqbot panel target <panel_id> --op add --groups <group_openid>
```

## 12. group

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

Some APIs are invite-only (`11253`).

## 13. guild

```bash
qqbot guild list
qqbot guild info <guild_id>
qqbot guild channels <guild_id>
qqbot guild channel <channel_id>
qqbot guild channel-admin create <guild_id> --name announcements --type 0
qqbot guild channel-admin update <channel_id> --file channel.json
qqbot guild channel-admin delete <channel_id>
```

`create` options: `--name`, `--type` (`0` text / `2` voice / `4` group), `--sub-type`, `--position`, `--parent-id`, `--private-type`, `--speak-permission`.

## 14. user / api

```bash
qqbot user info <openid>
```

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api GET /users/@me --query foo=bar --query baz=qux
qqbot api DELETE /v2/... --dry-run
```

`api` options: `--query`, `--body`, `--file`, `--dry-run`.

## 15. listen

```bash
qqbot listen
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
qqbot listen --ndjson
qqbot listen --raw
qqbot listen --once
qqbot listen --timeout 30
qqbot listen --save events.ndjson
```

Options: `--transport`, `--intents`, `--events`, `--raw`, `--once`, `--timeout`, `--webhook-port`, `--webhook-path`, `--save`.

Webhook is not supported.

## 16. plugin

```bash
qqbot plugin list
qqbot plugin add @qqbot-kit/plugin-health --yes
qqbot plugin add @qqbot-kit/plugin-health --no-install
qqbot plugin remove @qqbot-kit/plugin-health
qqbot plugin remove @qqbot-kit/plugin-health --no-uninstall
qqbot plugin enable @qqbot-kit/plugin-health
qqbot plugin disable @qqbot-kit/plugin-health
qqbot plugin check
qqbot plugin update
qqbot plugin update @qqbot-kit/plugin-health --latest
qqbot plugin doctor
qqbot plugin lock
qqbot plugin search bing
qqbot plugin info @qqbot-kit/plugin-bing-image
qqbot plugin create @acme/my-plugin
qqbot plugin create @acme/my-plugin --dir ./plugins/my-plugin --description "Example"
qqbot plugin link ../my-plugin
qqbot plugin pack
```

## 17. scheduler

```bash
qqbot scheduler list
qqbot scheduler add --name daily --cron "0 9 * * *" --target c2c:<openid> --content "Good morning"
qqbot scheduler add --name weekly --cron "0 9 * * 1" --target group:<group_openid> --content "Monday" --bot main
qqbot scheduler add --name disabled --cron "0 9 * * *" --target c2c:<openid> --content "x" --disabled
qqbot scheduler enable daily
qqbot scheduler disable daily
qqbot scheduler run daily
qqbot scheduler validate
qqbot scheduler remove daily
```

Restart after changes.

## 18. config

```bash
qqbot config list
qqbot config get defaultBot
qqbot config set defaultBot main
qqbot config unset defaultBot
qqbot config path
qqbot config edit
```

## 19. doctor / open / completion / update / inspect

```bash
qqbot doctor
qqbot open console
qqbot open docs
qqbot open agent
qqbot completion bash
qqbot completion zsh
qqbot completion fish
qqbot update
qqbot inspect
```

## 20. Common errors

| Error | Cause | Fix |
|---|---|---|
| `Bot alias not found` | Missing alias | `qqbot bot list` |
| `No bot credentials` | Empty config/env/store | `qqbot bot bind` |
| `HTTP 401` | Invalid token | `qqbot bot verify` |
| `biz 11253` | Invite-only API | Contact the platform |
| `40034105` | Group proactive permission | Use passive reply |
| `Non-interactive install requires --yes` | No TTY | Add `--yes` |
| `Target directory is not empty` | Existing files | `--force` or another dir |
| `Webhook mode is not supported` | Webhook | Use WebSocket |

## 21. Related

- [Usage](./usage.md)
- [Configuration](./configuration.md)
- [Runtime API](./runtime.md)
- [Plugins](./plugins.md)
- [Deployment](./deployment.md)
- [API coverage](./api-coverage.md)
