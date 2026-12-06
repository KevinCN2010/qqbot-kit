# 部署指南

本文覆盖 qqbot-kit 机器人的生产运行、Docker、systemd、健康检查、日志、监控、安全、升级和回滚。

当前版本只支持 **WebSocket** 事件传输。Webhook 模式暂时不支持。

## 1. 生产架构

一个典型的单实例部署：

```text
QQ 开放平台
   │  WebSocket（出站）
   ▼
Node.js 机器人进程
   ├─ 网关连接 / 自动重连
   ├─ 命令与插件
   ├─ 文件存储 .qqbot/
   └─ 健康检查 HTTP（可选，127.0.0.1:9090）
```

特点：

- 机器人主动连接 QQ 网关，不需要公网入站端口。
- 不需要反向代理暴露机器人本身。
- 健康检查端点建议只监听内网或 localhost。
- 文件存储是单进程的，默认不支持多实例共享。

## 2. 运行方式

### 直接运行

```bash
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=production pnpm start
```

### 使用进程管理器

当前 CLI 没有内置 PM2 配置。可以使用 systemd、Docker，或自行使用 PM2：

```bash
pm2 start "pnpm start" --name qqbot
pm2 save
pm2 startup
```

生产更推荐 systemd 或容器。

## 3. 环境变量与密钥

### 必需

```bash
QQBOT_APP_ID=
QQBOT_APP_SECRET=
```

或使用凭证库：

```bash
qqbot bot bind --alias main
```

### 常用

```bash
QQBOT_BOT_ALIAS=main
QQBOT_SANDBOX=false
NODE_ENV=production
```

### 密钥管理

- 不要把 `.env.local` 提交到仓库。
- `.env.local` 权限设为 `0600`。
- 容器环境使用 Docker secrets 或外部 secret manager。
- systemd 使用 `EnvironmentFile`，并限制文件权限。
- 不要在日志中打印 AppSecret、access token、完整请求头。

检查：

```bash
stat -c '%a %n' .env.local
# 600 .env.local
```

## 4. 构建

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

构建产物：

```text
dist/
```

`qqbot start` 会运行构建后的入口。确保 `package.json` 的 `start` 脚本指向正确文件。

## 5. Docker

### 生成文件

```bash
qqbot project add deploy docker
```

生成：

- `Dockerfile`
- `docker-compose.yml`
- `.dockerignore`

生成的 `Dockerfile` 是起点：

```dockerfile
FROM node:24-slim
WORKDIR /app
RUN corepack enable
COPY package.json ./
RUN pnpm install
COPY . .
RUN pnpm build
ENV NODE_ENV=production
CMD ["pnpm","start"]
```

### 构建与启动

```bash
docker compose build
docker compose up -d
docker compose logs -f
```

### 生产建议

生成的模板可以进一步加固：

```dockerfile
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN useradd -r -u 10001 qqbot && mkdir -p /app/.qqbot && chown -R qqbot:qqbot /app
USER qqbot
CMD ["pnpm","start"]
```

要点：

- 分阶段构建，运行镜像不包含源码和 devDependencies。
- 复制 lockfile，使用 `--frozen-lockfile`。
- 使用非 root 用户。
- 持久化 `.qqbot/`。
- 不要把 `.env.local` 打进镜像。

### docker-compose

```yaml
services:
  bot:
    build: .
    env_file:
      - .env.local
    restart: unless-stopped
    volumes:
      - qqbot-data:/app/.qqbot
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:9090/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s

volumes:
  qqbot-data:
```

健康检查需要先安装并启用 health 插件。

### 查看日志

```bash
docker compose logs -f --tail 200
docker compose ps
```

### 进入容器

```bash
docker compose exec bot sh
```

## 6. systemd

### 生成 unit

```bash
qqbot project add deploy systemd
```

生成 `deploy/qqbot.service`：

```ini
[Unit]
Description=QQ Bot (my-bot)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/path/to/my-bot
EnvironmentFile=/path/to/my-bot/.env.local
ExecStart=/usr/bin/env pnpm start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### 安装

```bash
sudo cp deploy/qqbot.service /etc/systemd/system/qqbot.service
sudo systemctl daemon-reload
sudo systemctl enable --now qqbot
sudo systemctl status qqbot
```

### 日志

```bash
journalctl -u qqbot -f
journalctl -u qqbot --since "1 hour ago"
journalctl -u qqbot -n 200 --no-pager
```

### 重启与停止

```bash
sudo systemctl restart qqbot
sudo systemctl stop qqbot
```

### 加固建议

```ini
[Service]
User=qqbot
Group=qqbot
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/path/to/my-bot/.qqbot
```

注意：`ProtectHome=true` 会阻止读取 `~/.config/qqbot/bots.json`，生产建议使用 `.env.local` 或调整路径。

### 环境文件权限

```bash
chmod 600 .env.local
```

## 7. 健康检查

### 安装 health 插件

```bash
qqbot plugin add @qqbot-kit/plugin-health --yes
```

### 配置

```ts
plugins: {
  options: {
    "@qqbot-kit/plugin-health": {
      host: "127.0.0.1",
      port: 9090,
      token: "可选 Bearer token",
    },
  },
},
```

### 端点

```bash
curl http://127.0.0.1:9090/healthz
curl http://127.0.0.1:9090/readyz
curl http://127.0.0.1:9090/metrics
```

`/healthz`：

```json
{ "status": "ok", "uptime": 123.45 }
```

`/readyz`：

```json
{
  "status": "ready",
  "bots": [{ "alias": "main", "ready": true }]
}
```

未就绪返回 `503`。

`/metrics` 输出 Prometheus 文本：

```text
qqbot_uptime_seconds 123.450
qqbot_bots_total 1
qqbot_bots_ready 1
```

### Token

```bash
curl -H "Authorization: Bearer <token>" http://127.0.0.1:9090/readyz
```

也支持查询参数 `?token=`，但生产更推荐 Header。

### 反向代理

不要把健康端点直接暴露公网。需要外部访问时，用 nginx/Caddy 加 TLS 和额外认证：

```nginx
location /qqbot/ {
  allow 10.0.0.0/8;
  deny all;
  proxy_pass http://127.0.0.1:9090/;
}
```

## 8. 日志

### 格式

```ts
logging: {
  level: "info",
  format: "json",
  name: "my-bot",
}
```

- 日志走 stderr。
- 事件调试走 stdout。
- 默认脱敏 `appSecret`、`access_token`、`authorization`、`file_data`。
- `--debug` 会输出更多请求细节，生产不要常开。

### journald

```bash
journalctl -u qqbot -o json
```

### Docker

```bash
docker compose logs -f
```

### Loki / ELK

JSON 日志可以直接采集。建议字段：

```text
level, time, msg, bot, plugin, traceId
```

### 日志轮转

- systemd 使用 journald 自带轮转。
- Docker 配置 `log-opts`：

```yaml
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "3"
```

## 9. 监控

### 进程

```bash
systemctl status qqbot
docker compose ps
ps -ef | grep qqbot
```

### 网关状态

```bash
qqbot bot status --timeout 20000
```

`bot status` 会建立一次 WebSocket，适合人工检查，不要高频调用。

### 指标

- `/metrics` 的 uptime、bot 总数、ready 数。
- 日志中的 `bot:disconnected`、`bot:error`。
- 进程内存/CPU。
- 主动消息失败率。

### 告警建议

- `readyz` 连续失败。
- 进程退出/重启。
- WebSocket 频繁断开。
- 主动消息 `40034105` 比例升高。
- 插件沙箱进程反复退出。

## 10. 安全

### 凭证

- 使用环境变量或凭证库。
- `.env.local` 权限 0600。
- 不提交 `.env.local`、`.qqbot/`、`bots.json`。
- 定期轮换 AppSecret。
- 导出凭证使用加密文件。

### 网络

- 开放平台配置 IP 白名单。
- 只开放必要出站连接。
- 健康端点不暴露公网。
- 容器使用独立网络。

### 插件

- 只安装可信插件。
- 不可信插件启用沙箱。
- 沙箱不是虚拟机，高安全场景用独立用户/容器。
- 提交 `qqbot.lock.json`，固定版本和 integrity。

### 依赖

```bash
pnpm audit
pnpm outdated
```

定期更新 `@qqbot-kit/core`、CLI、官方 SDK。

### 最小权限

- systemd 使用专用用户。
- 容器使用非 root。
- 文件系统只给 `.qqbot/` 写权限。
- 不把 Docker socket 挂进容器。

## 11. 升级

### 项目依赖

```bash
qqbot project upgrade --latest
pnpm test
pnpm build
```

或手动：

```bash
pnpm add @qqbot-kit/core@latest @tencent-connect/qqbot-nodejs@latest
pnpm add -D @qqbot-kit/cli@latest
```

### 检查

```bash
qqbot project doctor
qqbot plugin doctor
qqbot plugin lock
```

### 重启

```bash
sudo systemctl restart qqbot
# 或
docker compose up -d --build
```

### 升级顺序

1. 备份 `.qqbot/` 和 `.env.local`。
2. 更新依赖。
3. 跑测试和构建。
4. 检查插件兼容性。
5. 重启。
6. 观察 `readyz` 和日志。

## 12. 回滚

### 代码

- 保留上一版 `package.json`、`pnpm-lock.yaml`。
- 使用 Git tag 或 release。
- 容器保留上一版镜像 tag。

```bash
git checkout <previous-tag>
pnpm install --frozen-lockfile
pnpm build
sudo systemctl restart qqbot
```

### 数据

- 升级前备份 `.qqbot/`。
- 回滚后恢复 `.qqbot/`。
- 凭证轮换后重新 `qqbot bot verify`。

### 插件

```bash
qqbot plugin lock
```

回滚 `qqbot.plugins.json` 和 `qqbot.lock.json` 后重新安装。

## 13. 多实例

当前版本的文件存储是单进程的，默认不支持多实例共享：

- 会话持久化在 `.qqbot/kv.json`。
- 插件存储也在同一文件。
- 多个实例同时写会冲突。

如果必须多实例：

- 每个实例使用独立目录和独立机器人凭证。
- 或改用外部存储（当前未内置）。
- 不要多个实例共用同一个 AppID 的 WebSocket 会话。
- 主动消息配额是账号级的，多实例会竞争。

## 14. 平台限制

| 限制 | 说明 |
|---|---|
| WebSocket | 需要保持长连接，SDK 自动重连/RESUME |
| 主动消息 | 有额度和用户设置限制 |
| 群主动消息 | 可能需要群主/管理员授权 |
| 群信息/成员/黑名单 | 可能需要内邀白名单 |
| 频道接口 | 需要私域能力和管理员权限 |
| 富媒体 | 有大小和日额度限制 |
| 频道富媒体 | 官方接口限制 |
| Webhook | 当前不支持 |

## 15. 故障排查

### 启动失败

```bash
journalctl -u qqbot -n 200 --no-pager
docker compose logs --tail 200
```

检查：

- 环境变量是否加载。
- 凭证是否有效。
- `qqbot.config.*` 是否在正确目录。
- 端口是否被占用（health）。
- 插件是否加载失败。

### 连接失败

```bash
qqbot bot verify --ws
qqbot bot status
```

检查：

- IP 白名单。
- intents 是否在开放平台订阅。
- 网络是否能访问 `api.sgroup.qq.com`。
- 系统时间是否正确。

### 健康检查失败

```bash
curl -v http://127.0.0.1:9090/readyz
```

- 端口/主机配置。
- token 是否正确。
- Bot 是否 READY。

### 消息发不出

- 主动 vs 被动。
- `40034105` 权限。
- `11253` 白名单。
- 媒体大小/格式。

### 容器时区

```yaml
environment:
  TZ: Asia/Shanghai
```

或在 Dockerfile 安装 tzdata。

## 16. 生产检查清单

```text
[ ] Node >= 22.12
[ ] pnpm install --frozen-lockfile
[ ] typecheck / test / build 通过
[ ] .env.local 权限 0600 且未提交
[ ] 凭证校验通过
[ ] 开放平台 IP 白名单
[ ] intents 与订阅一致
[ ] WebSocket 连接稳定
[ ] health / readyz 正常
[ ] 日志已接入并脱敏
[ ] 指标与告警
[ ] 插件锁文件已提交
[ ] 不可信插件启用沙箱
[ ] .qqbot/ 已持久化
[ ] 备份与回滚方案
[ ] 升级流程演练
```

## 17. 相关文档

- [使用指南](./usage.md)
- [配置参考](./configuration.md)
- [运行时 API](./runtime.md)
- [插件使用](./plugins.md)
- [插件开发](./plugin-development/README.md)
- [沙箱](./plugin-development/sandbox.md)
- [CLI 参考](./cli.md)
