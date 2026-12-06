# CLI 参考

`qqbot` 是 qqbot-kit 的命令行工具，覆盖凭证、项目、消息、媒体、事件、菜单、面板、群、频道、插件、定时任务和部署。

## 1. 全局选项

```bash
qqbot [options] <command>
```

| 选项 | 说明 |
|---|---|
| `-V, --version` | 显示版本 |
| `--bot <alias>` | 指定机器人别名 |
| `--config <path>` | 指定 `qqbot.config.*` |
| `--cwd <dir>` | 工作目录 |
| `--json` | JSON 输出 |
| `--quiet` | 减少输出 |
| `--verbose` | 详细日志 |
| `--debug` | 调试日志与堆栈 |
| `--no-color` | 禁用颜色 |
| `--sandbox` | 使用 QQ 沙箱环境 |

示例：

```bash
qqbot --bot main msg send --target c2c:<openid> --content "hello"
qqbot --json plugin list
qqbot --cwd ./my-bot project doctor
```

## 2. 输出与退出码

### JSON

成功：

```json
{
  "ok": true,
  "data": {}
}
```

失败：

```json
{
  "ok": false,
  "error": {
    "code": "API",
    "message": "HTTP 400 · 业务码 11253",
    "httpStatus": 400,
    "bizCode": 11253,
    "path": "/v2/groups/..."
  }
}
```

### 退出码

| 码 | 含义 |
|---|---|
| `0` | 成功 |
| `1` | 通用错误 |
| `2` | 用法错误 |
| `3` | 认证错误 |
| `4` | API 错误 |
| `5` | 网络错误 |
| `6` | 未找到 |
| `7` | 冲突 |

## 3. bot

### bind

扫码绑定：

```bash
qqbot bot bind --alias main
qqbot bot bind --provider builtin --alias main
qqbot bot bind --provider connector --alias main
```

| 选项 | 说明 |
|---|---|
| `--provider` | `auto` / `builtin` / `connector` |
| `--alias` | 本地别名 |
| `--source` | 扫码页接入方标识 |
| `--timeout` | 超时毫秒 |
| `--no-qr` | 只打印链接，不渲染二维码 |
| `--sandbox` | 标记为沙箱机器人 |
| `--no-verify` | 绑定后不校验 |
| `--make-default` | 设为默认 |

### add

```bash
qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

| 选项 | 说明 |
|---|---|
| `--app-id` | AppID |
| `--app-secret` | 明文密钥（不推荐，会进入进程参数） |
| `--app-secret-stdin` | 从 stdin 读取 |
| `--alias` | 别名 |
| `--sandbox` | 沙箱标记 |
| `--no-verify` | 不校验 |
| `--make-default` | 设为默认 |

### list / use / show / remove

```bash
qqbot bot list
qqbot bot use main
qqbot bot show main
qqbot bot show main --show-secret
qqbot bot remove main --yes
```

### verify / status

```bash
qqbot bot verify
qqbot bot verify --ws
qqbot bot status --timeout 20000
```

`verify` 检查 token、机器人信息和网关；`status` 建立 WebSocket 并输出连接状态与延迟。

### me / guilds / share / token

```bash
qqbot bot me
qqbot bot guilds
qqbot bot share --callback-data hello
qqbot bot token
qqbot bot token --show-token
```

### export / import

```bash
qqbot bot export main --with-secrets --file bots.enc
qqbot bot export --all --with-secrets --file all.enc
qqbot bot import --file bots.enc
```

| 选项 | 说明 |
|---|---|
| `--file` | 文件路径 |
| `--all` | 导出全部 |
| `--with-secrets` | 导出完整密钥（AES-256-GCM） |
| `--passphrase` | 密码 |
| `--yes` | 跳过确认 |
| `--make-default` | 导入后设默认 |

## 4. create / init / templates

### create

```bash
qqbot create my-bot --template basic --bot main
qqbot create my-bot --template agent --pm pnpm
qqbot create my-bot --template minimal --no-install --no-git
```

| 选项 | 说明 |
|---|---|
| `--template` | `basic` / `agent` / `minimal` / `js` / `plugin` |
| `--dir` | 目标目录 |
| `--pm` | `pnpm` / `npm` / `yarn` |
| `--bot` | 绑定别名 |
| `--description` | 描述 |
| `--no-install` | 不安装依赖 |
| `--no-git` | 不初始化 git |
| `--force` | 覆盖非空目录 |
| `--local` | 使用本地 workspace 包 |

### init

```bash
qqbot init
qqbot init ./my-bot --template basic
qqbot init --force
```

### templates

```bash
qqbot templates list
qqbot templates list --json
```

## 5. project

### list / info / doctor

```bash
qqbot project list
qqbot project list ~/Project
qqbot project info
qqbot project doctor
```

`doctor` 检查配置、凭证、依赖和插件，失败时退出码非 0。

### link / unlink

```bash
qqbot project link main
qqbot project link main --export-env
qqbot project unlink
```

`--export-env` 会把 AppID/AppSecret 写入 `.env.local`（0600）。

### clean

```bash
qqbot project clean
qqbot project clean --all
```

`--all` 同时清理 `node_modules`。

### upgrade

```bash
qqbot project upgrade
qqbot project upgrade --latest
qqbot project upgrade --dry-run
```

### graph

```bash
qqbot project graph
qqbot project graph --format mermaid
qqbot project graph --format dot
qqbot project graph --format json
```

### eject

```bash
qqbot project eject
qqbot project eject --force
```

生成直接使用官方 SDK 的 standalone 入口。

### add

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
qqbot dev --port 3000
qqbot build
qqbot start
qqbot test
qqbot lint
```

`dev` 使用 `tsx watch`。`build` 输出到 `dist`。`start` 运行构建产物。`test` 调用 Vitest。`lint` 调用 ESLint。

## 7. msg

### send

```bash
qqbot msg send --target c2c:<openid> --content "hello"
qqbot msg send --target group:<group_openid> --content "收到" --msg-id <id>
qqbot msg send --target channel:<channel_id> --content "hello"
qqbot msg send --target dm:<guild_id> --content "hello"
```

| 选项 | 说明 |
|---|---|
| `--target` | `c2c:` / `group:` / `channel:` / `dm:` |
| `--type` | `text` / `markdown` / `ark` / `embed` / `media` / `card` / `input-notify` |
| `--content` | 文本 |
| `--markdown` | Markdown |
| `--media` | file_info JSON |
| `--card` | 图文卡片 JSON |
| `--ark` | Ark JSON |
| `--embed` | Embed JSON |
| `--keyboard` | 内联键盘 JSON |
| `--keyboard-file` | 键盘 JSON 文件 |
| `--file` | 完整请求体 JSON |
| `--msg-id` | 被动回复消息 ID |
| `--event-id` | 被动回复事件 ID |
| `--msg-seq` | 消息序号 |
| `--wakeup` | 互动召回 |
| `--reference` | 引用消息 ID |
| `--dry-run` | 只打印请求体 |

示例：

```bash
qqbot msg send --target c2c:<openid> --type markdown --markdown "# 标题"
qqbot msg send --target group:<group_openid> --type card --card '{"type":"tuwen","title":"标题"}'
qqbot msg send --target c2c:<openid> --type text --content "hello" --dry-run
```

### stream

```bash
qqbot msg stream --target c2c:<openid> --msg-id <id> --content "完整文本"
qqbot msg stream --target c2c:<openid> --msg-id <id> --file answer.md
qqbot msg stream --target c2c:<openid> --msg-id <id> --stdin
```

| 选项 | 说明 |
|---|---|
| `--chunk-size` | 每次追加字符数，默认 20 |
| `--interval` | 分片间隔毫秒，默认 300 |
| `--dry-run` | 只打印分片 |

仅 C2C。

### recall

```bash
qqbot msg recall --target c2c:<openid> --message-id <id>
```

### typing

```bash
qqbot msg typing --target c2c:<openid> --duration 30
```

### raw

```bash
qqbot msg raw --target group:<group_openid> --file body.json
qqbot msg raw --target c2c:<openid> --body '{"content":"hello","msg_type":0}'
```

## 8. media

### upload

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media upload --target group:<group_openid> --type file --file report.pdf
qqbot media upload --target c2c:<openid> --type image --url https://example.com/a.png
qqbot media upload --target c2c:<openid> --type image --base64 <data>
```

| 选项 | 说明 |
|---|---|
| `--target` | `c2c:` / `group:` |
| `--type` | `image` / `video` / `voice` / `file` |
| `--file` | 本地文件 |
| `--url` | 远程 URL |
| `--base64` | base64 |
| `--file-name` | 文件名 |
| `--no-send` | 只上传，不发送 |
| `--progress` | 打印进度 |

### send

```bash
qqbot media send --target group:<group_openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "请查收"
qqbot media send --target group:<group_openid> --type image --file cat.jpg --msg-id <id>
```

大于 5 MB 由 SDK 自动分片。

## 9. interaction

```bash
qqbot interaction ack <interaction_id> --code 0
```

| code | 含义 |
|---|---|
| `0` | 成功 |
| `1` | 失败 |
| `2` | 频繁 |
| `3` | 重复 |
| `4` | 无权限 |
| `5` | 仅管理员 |

## 10. menu

```bash
qqbot menu get
qqbot menu set --file menu.json
qqbot menu set --items '[{"name":"帮助","type":"click","key":"help"}]'
qqbot menu clear --yes
qqbot menu export --file menu.json
```

仅 C2C 全局菜单。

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

| 选项 | 说明 |
|---|---|
| `--scope` | `c2c` / `group` / `channel` / `dm` |
| `--cursor` | 分页游标 |
| `--limit` | 每页数量 |
| `--all` | 自动拉取全部 |
| `--op` | `add` / `del` |
| `--users` | 用户 openid，逗号分隔 |
| `--groups` | 群 openid，逗号分隔 |

## 12. group

```bash
qqbot group info <group_openid>
qqbot group state <group_openid>
qqbot group members <group_openid> --all
qqbot group member <group_openid> <member_openid>
qqbot group remove-members <group_openid> --members <openid>
```

### 入群申请

```bash
qqbot group join-requests <group_openid> --all
qqbot group approve <group_openid> <member_openid> --join-request-id <id>
qqbot group approve <group_openid> <member_openid> --join-request-id <id> --decline --reason "满员"
qqbot group approve <group_openid> <member_openid> --join-request-id <id> --blacklist
```

### 自动审批策略

```bash
qqbot group join-strategy list
qqbot group join-strategy create --file strategy.json
qqbot group join-strategy update <strategy_id> --file strategy.json
qqbot group join-strategy delete <strategy_id>
qqbot group join-strategy execute <strategy_id>
qqbot group join-strategy whitelist <strategy_id> --file whitelist.json
```

### 黑名单

```bash
qqbot group blacklist list <group_openid>
qqbot group blacklist add <group_openid> --members <openid>
qqbot group blacklist remove <group_openid> --members <openid>
```

### 禁言

```bash
qqbot group mute get <group_openid>
qqbot group mute set <group_openid> --member <openid> --until 2026-12-31T23:59:59+08:00
qqbot group mute clear <group_openid> --member <openid>
```

部分接口需要内邀白名单，错误码 `11253`。

## 13. guild

```bash
qqbot guild list
qqbot guild info <guild_id>
qqbot guild channels <guild_id>
qqbot guild channel <channel_id>
```

### 子频道管理

```bash
qqbot guild channel-admin create <guild_id> --name 公告区 --type 0
qqbot guild channel-admin create <guild_id> --name 语音房 --type 2
qqbot guild channel-admin update <channel_id> --file channel.json
qqbot guild channel-admin delete <channel_id>
```

创建选项：

| 选项 | 说明 |
|---|---|
| `--name` | 名称 |
| `--type` | `0` 文字 / `2` 语音 / `4` 分组 |
| `--sub-type` | 子类型 |
| `--position` | 排序 |
| `--parent-id` | 分组 ID |
| `--private-type` | 私密类型 |
| `--speak-permission` | 发言权限 |

## 14. user

```bash
qqbot user info <openid>
```

## 15. api

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api GET /users/@me --query foo=bar --query baz=qux
qqbot api DELETE /v2/... --dry-run
```

| 选项 | 说明 |
|---|---|
| `--query` | `key=value`，可重复 |
| `--body` | JSON |
| `--file` | JSON 文件 |
| `--dry-run` | 只打印请求 |

## 16. listen

```bash
qqbot listen
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
qqbot listen --ndjson
qqbot listen --raw
qqbot listen --once
qqbot listen --timeout 30
qqbot listen --save events.ndjson
```

| 选项 | 说明 |
|---|---|
| `--transport` | `websocket` / `webhook`（webhook 不支持） |
| `--intents` | 逗号分隔的 intents |
| `--events` | 只输出指定事件 |
| `--raw` | 同时输出 rawEvent |
| `--once` | 第一条事件后退出 |
| `--timeout` | 超时秒数 |
| `--save` | 追加写入 NDJSON |

事件走 stdout，日志走 stderr。

## 17. plugin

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
qqbot plugin create @acme/my-plugin --dir ./plugins/my-plugin --description "示例"
qqbot plugin link ../my-plugin
qqbot plugin pack
```

| 命令 | 说明 |
|---|---|
| `list` | 列出项目插件 |
| `add` | 安装 npm 插件或添加本地插件 |
| `remove` | 移除插件 |
| `enable` / `disable` | 启停 |
| `check` | 检查更新 |
| `update` | 更新 |
| `create` | 创建插件包 |
| `link` | 链接本地插件 |
| `doctor` | 检查清单、安装状态、兼容性 |
| `lock` | 生成 `qqbot.lock.json` |
| `search` | 搜索 npm 插件 |
| `info` | 查看 npm 插件信息 |
| `pack` | 校验并执行 `npm pack --dry-run` |

## 18. scheduler

```bash
qqbot scheduler list
qqbot scheduler add --name daily --cron "0 9 * * *" --target c2c:<openid> --content "早上好"
qqbot scheduler add --name weekly --cron "0 9 * * 1" --target group:<group_openid> --content "周一好" --bot main
qqbot scheduler add --name disabled --cron "0 9 * * *" --target c2c:<openid> --content "x" --disabled
qqbot scheduler enable daily
qqbot scheduler disable daily
qqbot scheduler run daily
qqbot scheduler validate
qqbot scheduler remove daily
```

任务写入 `qqbot.plugins.json` 的 scheduler options，重启后生效。

## 19. config

```bash
qqbot config list
qqbot config get defaultBot
qqbot config set defaultBot main
qqbot config unset defaultBot
qqbot config path
qqbot config edit
```

全局配置位于 `~/.config/qqbot/`。

## 20. doctor / open / completion / update / inspect

### doctor

```bash
qqbot doctor
```

检查 Node、pnpm、git、ffmpeg、凭证库、默认机器人、token。

### open

```bash
qqbot open console
qqbot open docs
qqbot open agent
```

### completion

```bash
qqbot completion bash
qqbot completion zsh
qqbot completion fish
```

输出 shell 补全脚本：

```bash
qqbot completion bash > ~/.local/share/bash-completion/completions/qqbot
```

### update

```bash
qqbot update
```

检查 CLI 新版本。

### inspect

```bash
qqbot inspect
```

加载项目并打印机器人、插件、命令、中间件。

## 21. 常见错误

| 错误 | 原因 | 处理 |
|---|---|---|
| `未找到机器人别名` | 别名不存在 | `qqbot bot list` |
| `没有可用的机器人凭证` | 凭证为空 | `qqbot bot bind` / 环境变量 |
| `HTTP 401` | token 无效 | `qqbot bot verify` |
| `业务码 11253` | 内邀白名单 | 联系平台 |
| `40034105` | 群主动消息权限 | 用被动回复 |
| `非交互环境安装插件请加 --yes` | 无 TTY | 加 `--yes` |
| `目标目录非空` | 目录已有文件 | `--force` 或换目录 |
| `Webhook 模式暂时不支持` | 使用了 webhook | 改 WebSocket |

## 22. 相关文档

- [使用指南](./usage.md)
- [配置参考](./configuration.md)
- [运行时 API](./runtime.md)
- [插件使用](./plugins.md)
- [部署指南](./deployment.md)
- [API 覆盖](./api-coverage.md)
