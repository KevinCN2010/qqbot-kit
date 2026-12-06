# @qqbot-kit/plugin-scheduler

qqbot-kit 定时消息插件，基于 `croner`。

```ts
plugins: {
  options: {
    "@qqbot-kit/plugin-scheduler": {
      timezone: "Asia/Shanghai",
      jobs: [
        {
          name: "daily",
          cron: "0 9 * * *",
          target: "c2c:<openid>",
          content: "早上好"
        }
      ]
    }
  }
}
```

`target` 支持 `c2c:`、`group:`、`channel:`、`dm:`。
