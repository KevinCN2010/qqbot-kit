# @qqbot-kit/plugin-admin

qqbot-kit 管理员插件。提供 `/admin-ping`、`/admin-status`、`/admin-plugins`、`/admin-commands`。

```ts
plugins: {
  options: {
    "@qqbot-kit/plugin-admin": { owners: ["<sender-openid>"] }
  }
}
```

未配置 `owners` 时管理命令默认禁用。
