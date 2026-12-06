# @qqbot-kit/plugin-health

qqbot-kit 健康检查插件。默认监听 `127.0.0.1:9090`。

- `GET /healthz`
- `GET /readyz`
- `GET /metrics`

```ts
plugins: {
  options: {
    "@qqbot-kit/plugin-health": {
      host: "127.0.0.1",
      port: 9090,
      token: "可选 Bearer token"
    }
  }
}
```

配置 `token` 后，请求需要携带 `Authorization: Bearer <token>` 或 `?token=<token>`。
