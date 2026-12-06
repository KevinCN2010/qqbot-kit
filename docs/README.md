# qqbot-kit 文档

QQ 官方机器人第三方开发框架与 CLI。当前版本 **0.1.2**。

## 文档语言

- [中文文档](./zh/README.md)
- [English documentation](./en/README.md)

## 按角色阅读

### 第一次使用

1. [使用指南（中文）](./zh/usage.md) — 安装、绑定、创建项目、发消息。
2. [CLI 参考（中文）](./zh/cli.md) — 查具体命令和参数。
3. [配置参考（中文）](./zh/configuration.md) — 配置 Bot、中间件、插件。

### 部署上线

1. [部署指南（中文）](./zh/deployment.md) — Docker、systemd、健康检查、日志、安全、升级。
2. [配置参考](./zh/configuration.md) — 生产配置。
3. [插件使用](./zh/plugins.md) — 锁文件与官方插件。

### 开发插件

1. [插件开发总览](./zh/plugin-development/README.md) — 能力地图与学习路径。
2. [快速开始](./zh/plugin-development/getting-started.md) — 创建、构建、链接。
3. [命令](./zh/plugin-development/commands.md)、[事件](./zh/plugin-development/events.md)、[存储](./zh/plugin-development/storage.md)。
4. [沙箱](./zh/plugin-development/sandbox.md)、[测试](./zh/plugin-development/testing.md)、[发布](./zh/plugin-development/publishing.md)。

### 查 API

1. [API 覆盖（中文）](./zh/api-coverage.md) — 官方接口与 CLI 映射。
2. [运行时 API（中文）](./zh/runtime.md) — App、DI、命令、中间件、事件。
3. [CLI 参考](./zh/cli.md) — `qqbot api` 兜底。

## 文档地图

| 文档 | 内容 | 适合 |
|---|---|---|
| [使用指南（中文）](./zh/usage.md) | 安装、绑定、项目、消息、媒体、事件、群、频道、插件 | 所有用户 |
| [CLI 参考（中文）](./zh/cli.md) | 全部命令、参数、示例、退出码 | 所有用户 |
| [配置参考（中文）](./zh/configuration.md) | 配置加载、字段、默认值、环境变量、凭证 | 开发者/运维 |
| [运行时 API（中文）](./zh/runtime.md) | App、生命周期、DI、命令、中间件、事件、存储、多 Bot | 框架使用者 |
| [插件使用（中文）](./zh/plugins.md) | 安装、锁文件、官方插件、scheduler、安全 | 使用者 |
| [插件开发（中文）](./zh/plugin-development/README.md) | 17 篇插件开发专题 | 插件作者 |
| [沙箱（中文）](./zh/sandbox.md) | 子进程、权限、网络白名单、限制 | 插件作者/运维 |
| [部署指南（中文）](./zh/deployment.md) | Docker、systemd、健康检查、日志、安全、升级 | 运维 |
| [API 覆盖（中文）](./zh/api-coverage.md) | 官方接口、CLI、权限、限制 | 开发者 |

英文文档结构相同，入口：[English documentation](./en/README.md)。

## 插件开发子目录

插件开发已按功能拆分：

```text
plugin-development/
├─ README.md            总览与学习路径
├─ getting-started.md   创建、构建、链接
├─ manifest.md          包结构与 qqbot 清单
├─ lifecycle.md         apply / onReady / onStop / effect
├─ context.md           ctx 全部字段
├─ commands.md          命令、参数、权限、冷却
├─ events.md            事件与原始事件
├─ middleware.md        中间件与注册时机
├─ storage.md           命名空间、TTL、驱动
├─ services.md          DI 与跨插件服务
├─ messaging.md         消息、媒体、流式
├─ configuration.md     configSchema 与合并
├─ sandbox.md           沙箱能力与限制
├─ testing.md           测试工具与示例
├─ publishing.md        构建、npm 发布、锁文件
├─ best-practices.md    安全、幂等、性能
└─ troubleshooting.md   常见错误
```

## 机器可读文件

- [API 覆盖矩阵](./api-coverage.json)

## 文档约定

- 命令示例默认使用 pnpm。
- 版本号以当前仓库 `0.1.2` 为准。
- Webhook 模式明确不支持，所有示例使用 WebSocket。
- 沙箱是进程级最佳努力隔离，不是虚拟机。
- 中文文档与英文文档保持相同章节结构。

## 反馈

发现文档错误或缺失，请在仓库提 issue，附上：

- 文档路径
- 期望内容
- 实际行为
- qqbot-kit 版本
