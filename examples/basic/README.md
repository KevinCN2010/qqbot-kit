# qqbot-kit-example

由 `qqbot create` 生成的 QQ 官方机器人项目。

## 开发

```bash
pnpm install
pnpm dev
```

首次运行前，先绑定机器人：

```bash
qqbot bot bind
qqbot project link <alias>
```

## 结构

- `qqbot.config.ts` — 机器人、中间件、插件与存储配置。
- `src/index.ts` — 应用入口。
- `src/commands/` — 命令。
- `src/plugins/` — 本地插件。
- `test/` — 测试。
