# Deployment

This guide covers production runtime, Docker, systemd, health checks, logging, monitoring, security, upgrades, and rollback.

Only **WebSocket** transport is supported. Webhook is not supported yet.

## 1. Architecture

```text
QQ Open Platform
   │  WebSocket (outbound)
   ▼
Node.js bot process
   ├─ gateway / auto-reconnect
   ├─ commands and plugins
   ├─ file storage .qqbot/
   └─ health HTTP (optional, 127.0.0.1:9090)
```

- The bot connects outbound; no public inbound port is needed.
- A reverse proxy is not required for the bot itself.
- Keep health endpoints on localhost or a private network.
- File storage is single-process; multi-instance sharing is not supported.

## 2. Running

```bash
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=production pnpm start
```

Process managers:

- systemd
- Docker
- PM2 (not built in)

```bash
pm2 start "pnpm start" --name qqbot
pm2 save
pm2 startup
```

## 3. Environment and secrets

Required:

```bash
QQBOT_APP_ID=
QQBOT_APP_SECRET=
```

Or the credential store:

```bash
qqbot bot bind --alias main
```

Common:

```bash
QQBOT_BOT_ALIAS=main
QQBOT_SANDBOX=false
NODE_ENV=production
```

Rules:

- Never commit `.env.local`.
- `chmod 600 .env.local`.
- Use Docker secrets or an external secret manager in containers.
- Use systemd `EnvironmentFile` with restricted permissions.
- Never log AppSecret, access tokens, or full headers.

```bash
stat -c '%a %n' .env.local
# 600 .env.local
```

## 4. Build

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

Output: `dist/`.

Ensure `package.json` `start` points to the built entry.

## 5. Docker

```bash
qqbot project add deploy docker
```

Generates `Dockerfile`, `docker-compose.yml`, `.dockerignore`.

Generated Dockerfile:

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

Build and run:

```bash
docker compose build
docker compose up -d
docker compose logs -f
```

### Production hardening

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

- Multi-stage build.
- Copy the lockfile and use `--frozen-lockfile`.
- Run as non-root.
- Persist `.qqbot/`.
- Do not bake `.env.local` into the image.

### Compose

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

Health checks require the health plugin.

## 6. systemd

```bash
qqbot project add deploy systemd
```

Generated `deploy/qqbot.service`:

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

Install:

```bash
sudo cp deploy/qqbot.service /etc/systemd/system/qqbot.service
sudo systemctl daemon-reload
sudo systemctl enable --now qqbot
sudo systemctl status qqbot
```

Logs:

```bash
journalctl -u qqbot -f
journalctl -u qqbot --since "1 hour ago"
journalctl -u qqbot -n 200 --no-pager
```

Restart/stop:

```bash
sudo systemctl restart qqbot
sudo systemctl stop qqbot
```

Hardening:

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

`ProtectHome=true` blocks `~/.config/qqbot/bots.json`; use `.env.local` in production or adjust paths.

## 7. Health checks

```bash
qqbot plugin add @qqbot-kit/plugin-health --yes
```

```ts
plugins: {
  options: {
    "@qqbot-kit/plugin-health": {
      host: "127.0.0.1",
      port: 9090,
      token: "optional bearer token",
    },
  },
},
```

Endpoints:

```bash
curl http://127.0.0.1:9090/healthz
curl http://127.0.0.1:9090/readyz
curl http://127.0.0.1:9090/metrics
```

`/readyz` returns `503` until all bots are ready.

Metrics:

```text
qqbot_uptime_seconds 123.450
qqbot_bots_total 1
qqbot_bots_ready 1
```

With a token:

```bash
curl -H "Authorization: Bearer <token>" http://127.0.0.1:9090/readyz
```

Do not expose health endpoints publicly. Use a private network or authenticated reverse proxy.

## 8. Logging

```ts
logging: {
  level: "info",
  format: "json",
  name: "my-bot",
}
```

- Logs go to stderr; event debugging goes to stdout.
- Secrets are redacted by default.
- `--debug` is for development only.
- Use journald or Docker log rotation.

```yaml
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "3"
```

## 9. Monitoring

Process:

```bash
systemctl status qqbot
docker compose ps
ps -ef | grep qqbot
```

Gateway:

```bash
qqbot bot status --timeout 20000
```

Metrics and alerts:

- `readyz` failures.
- Process restarts.
- Frequent disconnects.
- Proactive message `40034105` rate.
- Sandbox process exits.
- Memory/CPU usage.

## 10. Security

### Credentials

- Environment variables or the credential store.
- `.env.local` mode 0600.
- Do not commit `.env.local`, `.qqbot/`, or `bots.json`.
- Rotate AppSecret regularly.
- Encrypt credential exports.

### Network

- Configure the platform IP allowlist.
- Limit outbound connections.
- Keep health endpoints private.
- Use an isolated container network.

### Plugins

- Install only trusted plugins.
- Sandbox untrusted plugins.
- The sandbox is not a VM; use a separate user/container for high security.
- Commit `qqbot.lock.json`.

### Dependencies

```bash
pnpm audit
pnpm outdated
```

### Least privilege

- Dedicated systemd user.
- Non-root container.
- Write access only to `.qqbot/`.
- Do not mount the Docker socket.

## 11. Upgrades

```bash
qqbot project upgrade --latest
pnpm test
pnpm build
```

Manual:

```bash
pnpm add @qqbot-kit/core@latest @tencent-connect/qqbot-nodejs@latest
pnpm add -D @qqbot-kit/cli@latest
```

Checks:

```bash
qqbot project doctor
qqbot plugin doctor
qqbot plugin lock
```

Restart:

```bash
sudo systemctl restart qqbot
# or
docker compose up -d --build
```

Order:

1. Back up `.qqbot/` and `.env.local`.
2. Update dependencies.
3. Test and build.
4. Check plugin compatibility.
5. Restart.
6. Watch `readyz` and logs.

## 12. Rollback

- Keep the previous `package.json` and `pnpm-lock.yaml`.
- Use Git tags or release versions.
- Keep the previous container image tag.

```bash
git checkout <previous-tag>
pnpm install --frozen-lockfile
pnpm build
sudo systemctl restart qqbot
```

Data:

- Back up `.qqbot/` before upgrades.
- Restore it after rollback.
- Re-run `qqbot bot verify` after credential rotation.

## 13. Multiple instances

The file store is single-process:

- Sessions live in `.qqbot/kv.json`.
- Plugin storage is in the same file.
- Concurrent writes conflict.

If multiple instances are required:

- Use separate directories and separate bot credentials.
- Or use an external store (not built in).
- Do not share one AppID's WebSocket session.
- Proactive quotas are account-wide.

## 14. Platform limits

| Limit | Notes |
|---|---|
| WebSocket | Keep connected; SDK reconnects/resumes |
| Proactive messages | Quotas and user settings |
| Group proactive | May need owner/admin permission |
| Group APIs | May be invite-only |
| Guild APIs | Private-domain capability and admin |
| Media | Size and daily quotas |
| Channel media | Official API limits |
| Webhook | Not supported |

## 15. Troubleshooting

### Startup

```bash
journalctl -u qqbot -n 200 --no-pager
docker compose logs --tail 200
```

Check env, credentials, config location, ports, and plugin errors.

### Connection

```bash
qqbot bot verify --ws
qqbot bot status
```

Check IP allowlist, intents, network access to `api.sgroup.qq.com`, and system time.

### Health

```bash
curl -v http://127.0.0.1:9090/readyz
```

Check host/port, token, and bot readiness.

### Messages

- Passive vs proactive.
- `40034105` permission.
- `11253` allowlist.
- Media size/format.

### Container timezone

```yaml
environment:
  TZ: Asia/Shanghai
```

## 16. Production checklist

```text
[ ] Node >= 22.12
[ ] pnpm install --frozen-lockfile
[ ] typecheck / test / build pass
[ ] .env.local mode 0600 and not committed
[ ] Credentials verified
[ ] Platform IP allowlist
[ ] intents match the subscription
[ ] WebSocket stable
[ ] health / readyz OK
[ ] Logs shipped and redacted
[ ] Metrics and alerts
[ ] Plugin lockfile committed
[ ] Untrusted plugins sandboxed
[ ] .qqbot/ persisted
[ ] Backup and rollback plan
[ ] Upgrade rehearsed
```

## 17. Related

- [Usage](./usage.md)
- [Configuration](./configuration.md)
- [Runtime API](./runtime.md)
- [Plugins](./plugins.md)
- [Plugin development](./plugin-development/README.md)
- [Sandbox](./plugin-development/sandbox.md)
- [CLI reference](./cli.md)
