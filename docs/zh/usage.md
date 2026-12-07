# 使用指南

本文覆盖从安装、绑定机器人、创建项目，到发消息、调试事件、管理群/频道和使用插件的完整流程。

## 1. 环境要求

| 依赖 | 要求 |
|---|---|
| Node.js | >= 22.12 |
| pnpm | 推荐，模板默认 |
| 操作系统 | Linux / macOS / Windows（WSL） |
| QQ 机器人 | 已在 QQ 开放平台创建 |
| 事件订阅 | 已开启 WebSocket |

可选：

- `ffmpeg`：语音消息
- `git`：项目管理
- Docker / systemd：部署

检查：

```bash
node --version
pnpm --version
qqbot doctor
```

## 2. 安装 CLI

### 全局安装

```bash
pnpm add -g @qqbot-kit/cli@latest
qqbot --version
```

### 不安装直接运行

```bash
pnpm dlx @qqbot-kit/cli@latest --help
```

### 更新

```bash
pnpm add -g @qqbot-kit/cli@latest
```

### 命令结构

```text
qqbot <group> <command> [options]
```

所有命令支持：

```text
--json      机器可读输出
--quiet     减少输出
--debug     调试日志
--no-color  禁用颜色
--cwd       指定项目目录
--config    指定配置文件
--bot       指定机器人别名
```

## 3. 绑定机器人

官方没有创建机器人的 API。请先在 [QQ 开放平台](https://q.qq.com/) 网页创建机器人，拿到 AppID / AppSecret。

### 扫码绑定

```bash
qqbot bot bind --alias main
```

默认使用 CLI 内置扫码实现。流程：

1. 生成二维码。
2. 用手机 QQ 扫码。
3. 确认授权。
4. 凭证写入 `~/.config/qqbot/bots.json`。

### 使用 connector

```bash
qqbot bot bind --provider connector --alias main
```

需要本地安装：

```bash
pnpm add -g @tencent-connect/qqbot-connector
```

### 手动填写

```bash
qqbot bot bind --provider manual --alias main
```

会提示输入 AppID / AppSecret。

### 直接添加

```bash
qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

`--app-secret-stdin` 从标准输入读取密钥，避免进入 shell 历史：

```bash
read -rs SECRET
printf '%s' "$SECRET" | qqbot bot add --app-id <id> --app-secret-stdin --alias main
```

### 查看与切换

```bash
qqbot bot list
qqbot bot show main
qqbot bot use main
qqbot bot show main --show-secret
```

### 校验

```bash
qqbot bot verify
qqbot bot verify --ws
qqbot bot status
qqbot bot me
qqbot bot guilds
```

- `verify`：获取 access token。
- `verify --ws`：建立 WebSocket 并等待 READY。
- `status`：连接状态、ping。
- `me`：`/users/@me`。
- `guilds`：机器人所在频道列表。

### 分享链接

```bash
qqbot bot share --callback-data hello
```

### Token

```bash
qqbot bot token
qqbot bot token --show-token
```

默认脱敏显示。

### 删除

```bash
qqbot bot remove main
qqbot bot remove main --yes
```

### 导出 / 导入

```bash
qqbot bot export main --with-secrets --file bots.enc
qqbot bot import --file bots.enc
```

- 使用 AES-256-GCM 加密。
- 需要密码。
- 不带 `--with-secrets` 只导出元数据。

### 凭证库

位置：

```text
~/.config/qqbot/bots.json
```

权限：

```text
目录 0700
文件 0600
```

结构：

```json
{
  "version": 1,
  "defaultBot": "main",
  "bots": {
    "main": {
      "alias": "main",
      "appId": "...",
      "appSecret": "...",
      "source": "manual",
      "sandbox": false,
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

## 4. 创建项目

### 模板

```bash
qqbot templates list
```

| 模板 | 用途 |
|---|---|
| `basic` | WebSocket + 标准中间件 + `/ping` |
| `agent` | C2C 流式 + 群聊降级 + LLM 适配器接口 |
| `minimal` | 直接使用官方 SDK，不引入运行时 |
| `js` | JavaScript ESM |
| `plugin` | 插件包 |

Webhook 模板暂时不支持。

### 创建

```bash
qqbot create my-bot --template basic --bot main
cd my-bot
qqbot project link main
pnpm dev
```

`--bot` 会把凭证写入项目 `.env.local`。

### 在当前目录初始化

```bash
mkdir my-bot && cd my-bot
qqbot init --template basic
```

### 项目结构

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
├─ package.json
├─ pnpm-lock.yaml
└─ tsconfig.json
```

### 项目命令

```bash
qqbot dev
qqbot build
qqbot start
qqbot test
qqbot lint
```

- `dev`：`tsx watch`。
- `build`：构建到 `dist`。
- `start`：运行构建产物。
- `test`：Vitest。
- `lint`：类型检查/代码检查。

### 项目信息

```bash
qqbot project info
qqbot project doctor
qqbot project clean
```

### 链接机器人

```bash
qqbot project link main
qqbot project link main --export-env
qqbot project unlink
```

### 升级

```bash
qqbot project upgrade --latest
```

会更新 `@qqbot-kit/core`、CLI、SDK 等依赖，并提示需要手动处理的变化。

### 依赖图

```bash
qqbot project graph
qqbot project graph --format mermaid
```

### 裸 SDK 入口

```bash
qqbot project eject
```

生成不依赖 qqbot-kit 运行时的入口。不会自动迁移插件和命令。

### 生成代码

```bash
qqbot project add command help
qqbot project add middleware timing
qqbot project add event welcome
qqbot project add service weather
qqbot project add plugin my-plugin
```

### 部署文件

```bash
qqbot project add deploy docker
qqbot project add deploy systemd
```

详见[部署指南](./deployment.md)。

## 5. 消息

### 目标格式

```text
c2c:<openid>
group:<group_openid>
channel:<channel_id>
dm:<guild_id>
```

### 主动消息与被动回复

- 传 `--msg-id` 或 `--event-id`：被动回复。
- 都不传：主动消息。

```bash
# 主动文本
qqbot msg send --target c2c:<openid> --content "hello"

# 被动回复
qqbot msg send --target group:<group_openid> --content "收到" --msg-id <inbound_msg_id>
```

平台限制：

- 被动回复受回复窗口和次数限制。
- 主动消息受额度、用户设置、群权限限制。
- 群主动消息可能返回 `40034105`。

### 文本

```bash
qqbot msg send --target c2c:<openid> --type text --content "hello"
```

### Markdown

```bash
qqbot msg send --target c2c:<openid> --type markdown --markdown "# 标题\n\n内容"
```

从文件读取时用命令替换：

```bash
qqbot msg send --target c2c:<openid> --type markdown --markdown "$(cat answer.md)"
```

需要 Bot 开启 `markdownSupport`。

### 图文卡片

```bash
qqbot msg send --target c2c:<openid> --type card --card '{"type":"tuwen","title":"标题"}'
```

### Ark / Embed

```bash
qqbot msg send --target group:<group_openid> --type ark --ark '{"type":23,"kv":[]}'
qqbot msg send --target group:<group_openid> --type embed --embed '{"title":"标题"}'
```

具体字段以官方文档为准。

### 富媒体

```bash
qqbot msg send --target c2c:<openid> --type media --media '{"file_uuid":"..."}'
```

通常用 `qqbot media` 更直接。

### 流式消息

```bash
qqbot msg stream --target c2c:<openid> --msg-id <id> --file answer.md
```

仅 C2C，节流最小 300ms。

### 撤回

```bash
qqbot msg recall --target c2c:<openid> --message-id <id>
```

### 输入中

```bash
qqbot msg typing --target c2c:<openid> --duration 30
```

### 原始消息体

```bash
qqbot msg raw --target group:<group_openid> --file body.json
```

### 键盘按钮

通过 `--keyboard` 传 JSON：

```bash
qqbot msg send --target c2c:<openid> --type text --content "选择" \
  --keyboard '{"content":{"rows":[{"buttons":[{"id":"1","render_data":{"label":"按钮","visited_label":"已点"},"action":{"type":2,"data":"click"}}]}]}}'
```

### 引用

```bash
qqbot msg send --target group:<group_openid> --content "回复" \
  --msg-id <id> --reference <id>
```

## 6. 媒体

### 上传

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media upload --target group:<group_openid> --type file --file report.pdf
qqbot media upload --target c2c:<openid> --type voice --file hello.mp3
qqbot media upload --target c2c:<openid> --type video --file demo.mp4
```

### 发送

```bash
qqbot media send --target group:<group_openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "请查收"
qqbot media send --target group:<group_openid> --type image --file cat.jpg --msg-id <id>
```

### 大小与分片

- 小文件直接上传。
- 大于 5 MB 由官方 SDK 自动分片。
- 平台有大小和日额度限制。

### 频道媒体

频道富媒体上传受官方接口限制，当前版本以字段透传为主。

## 7. 事件调试

### 基本

```bash
qqbot listen --bot main
```

### 过滤事件

```bash
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
```

### NDJSON

```bash
qqbot listen --ndjson
```

事件走 stdout，日志走 stderr，适合管道：

```bash
qqbot listen --ndjson | jq -c 'select(.type=="C2C_MESSAGE_CREATE")'
```

### 原始事件

```bash
qqbot listen --raw
```

### 一次退出

```bash
qqbot listen --once
```

### 超时

```bash
qqbot listen --timeout 30
```

### 保存

```bash
qqbot listen --save events.ndjson
```

### Webhook

Webhook 模式暂时不支持，`--transport webhook` 会直接报错。

## 8. 菜单、面板、交互

### 菜单

```bash
qqbot menu get
qqbot menu set --file menu.json
qqbot menu clear
qqbot menu export --file menu.json
```

菜单结构示例：

```json
{
  "items": [
    {
      "name": "帮助",
      "type": "click",
      "key": "help"
    }
  ]
}
```

### 指令面板

```bash
qqbot panel list --scope c2c --all
qqbot panel get <panel_id>
qqbot panel create --file panel.json
qqbot panel update <panel_id> --file panel.json
qqbot panel delete <panel_id>
qqbot panel target <panel_id> --op add --users <openid>
qqbot panel target <panel_id> --op del --users <openid>
```

### 交互确认

```bash
qqbot interaction ack <interaction_id> --code 0
```

## 9. 群

```bash
qqbot group info <group_openid>
qqbot group state <group_openid>
qqbot group members <group_openid> --all
qqbot group member <group_openid> <member_openid>
qqbot group join-requests <group_openid> --all
qqbot group approve <group_openid> <member_openid> --join-request-id <id>
qqbot group approve <group_openid> <member_openid> --join-request-id <id> --decline --reason "满员"
qqbot group blacklist list <group_openid>
qqbot group blacklist add <group_openid> --members <openid>
qqbot group blacklist remove <group_openid> --members <openid>
qqbot group mute get <group_openid>
qqbot group mute set <group_openid> --member <openid> --until 2026-12-31T23:59:59+08:00
qqbot group mute clear <group_openid> --member <openid>
qqbot group join-strategy list
qqbot group join-strategy create --file strategy.json
```

部分接口需要内邀白名单，错误码 `11253`。

## 10. 频道

```bash
qqbot guild list
qqbot guild info <guild_id>
qqbot guild channels <guild_id>
qqbot guild channel <channel_id>
qqbot guild channel-admin create <guild_id> --name 公告区 --type 0
qqbot guild channel-admin update <channel_id> --file channel.json
qqbot guild channel-admin delete <channel_id>
```

频道接口需要私域能力和管理员权限。

## 11. 用户

```bash
qqbot user info <openid>
```

## 12. 原始 API

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api GET /users/@me --query '{"foo":"bar"}'
```

用于 SDK 未封装的接口。

## 13. 插件

### 安装

```bash
qqbot plugin add @qqbot-kit/plugin-admin --yes
qqbot plugin add @qqbot-kit/plugin-health --yes
qqbot plugin add @qqbot-kit/plugin-scheduler --yes
qqbot plugin add @qqbot-kit/plugin-bing-image --yes
```

### 查看

```bash
qqbot plugin list
qqbot plugin check
qqbot plugin doctor
```

### 更新

```bash
qqbot plugin update
qqbot plugin lock
```

### 搜索

```bash
qqbot plugin search bing
qqbot plugin search weather --json
```

### 启停

```bash
qqbot plugin disable @qqbot-kit/plugin-health
qqbot plugin enable @qqbot-kit/plugin-health
qqbot plugin remove @qqbot-kit/plugin-health
```

### 本地插件

```bash
qqbot plugin create @acme/my-plugin
qqbot plugin link ../my-plugin
qqbot plugin pack
```

### 官方插件

| 插件 | 作用 |
|---|---|
| `plugin-admin` | 管理命令 |
| `plugin-health` | `/healthz`、`/readyz`、`/metrics` |
| `plugin-scheduler` | cron 定时消息 |
| `plugin-bing-image` | `/image` 每日 Bing 壁纸 |
| `plugin-fun` | 娱乐工具箱 |
| `plugin-lab` | 插件能力实验室（测试） |
| `plugin-lab-sandbox` | 沙箱实验室（测试） |

### scheduler

```bash
qqbot scheduler add --name daily --cron "0 9 * * *" --target c2c:<openid> --content "早上好"
qqbot scheduler list
qqbot scheduler enable daily
qqbot scheduler disable daily
qqbot scheduler run daily
qqbot scheduler validate
qqbot scheduler remove daily
```

修改后重启机器人。

### 插件开发

见[插件开发文档](./plugin-development/README.md)。

## 14. 配置

优先级：

```text
命令行参数 > 环境变量 > .env.local / .env > qqbot.config.* > 凭证库 > 默认值
```

常用环境变量：

```bash
QQBOT_APP_ID=
QQBOT_APP_SECRET=
QQBOT_BOT_ALIAS=main
QQBOT_SANDBOX=false
```

完整字段见[配置参考](./configuration.md)。

## 15. 部署

```bash
qqbot project add deploy docker
qqbot project add deploy systemd
```

生产建议：

```bash
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=production pnpm start
```

详见[部署指南](./deployment.md)。

## 16. 常见问题

| 现象 | 排查 |
|---|---|
| `未找到机器人别名` | `qqbot bot list` / `qqbot bot bind` |
| `没有可用的机器人凭证` | 配置、环境变量、凭证库 |
| `11253` | 接口需要内邀白名单 |
| `40034105` | 群主动消息权限或用户设置 |
| Webhook 报错 | 当前不支持，改用 WebSocket |
| 语音失败 | 检查 ffmpeg / silk-wasm / mpg123-decoder |
| 群消息不触发 | @ 门禁、群消息模式、intents、平台权限 |
| 命令无响应 | 前缀、scope、authorize、冷却、中间件 |
| 图片发不出 | URL 可访问、格式、大小、权限 |
| 配置不生效 | 是否重启、键名是否匹配 |

## 17. 最佳实践

- 凭证只放环境变量或凭证库，不提交。
- `.env.local`、`.qqbot/`、`dist/`、`node_modules/` 不提交。
- 生产使用 `logging.format: "json"`。
- 插件锁文件提交到仓库。
- 不可信插件启用沙箱。
- 群主动消息先验证被动回复。
- 大文件先压缩。
- 定期 `qqbot doctor` / `qqbot plugin doctor`。

## 18. 相关文档

- [CLI 参考](./cli.md)
- [配置参考](./configuration.md)
- [运行时 API](./runtime.md)
- [插件使用](./plugins.md)
- [插件开发](./plugin-development/README.md)
- [部署指南](./deployment.md)
- [API 覆盖](./api-coverage.md)
