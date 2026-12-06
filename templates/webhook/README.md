# {{name}}

Webhook 模式的 QQ 官方机器人项目。

## 注意

QQ 开放平台只允许回调地址使用 `80`、`443`、`8080`、`8443` 端口，并要求公网 HTTPS。
本地开发可用隧道把 `http://127.0.0.1:8080/qqbot` 暴露为 HTTPS。

## 开发

```bash
pnpm install
pnpm dev
```

在开放平台把事件订阅方式切换为 Webhook，并填写公网回调地址。
