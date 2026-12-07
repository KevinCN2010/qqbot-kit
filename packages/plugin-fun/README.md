# @qqbot-kit/plugin-fun

娱乐工具箱，qqbot-kit 官方测试插件。**不发布到 npm**，仅用于本地演示和测试。

## 命令

| 命令 | 说明 |
|---|---|
| `/fun` | 娱乐菜单 |
| `/dice [面数]` | 掷骰子，默认 6 面 |
| `/coin` | 抛硬币 |
| `/choose <选项...>` | 随机选择，支持空格、`\|`、`，` 分隔 |
| `/roll [最小] [最大]` | 随机整数，默认 1-100 |
| `/rps <石头\|剪刀\|布>` | 猜拳 |
| `/8ball <问题>` | 魔法 8 号球 |
| `/fortune` | 今日运势，同一天同一用户稳定 |
| `/rate <内容>` | 给内容打分 |
| `/ship <名字1> <名字2>` | 配对指数；特定组合固定 100% 并祝 99 |
| `/joke` | 随机冷笑话 |
| `/quote` | 随机语录 |
| `/trivia` | 随机冷知识 |
| `/guess [数字\|stop]` | 猜数字游戏，1-100，10 分钟有效 |

## 安装到本地项目

```bash
# 先构建
pnpm --filter @qqbot-kit/plugin-fun build

# 在机器人项目中添加本地插件
qqbot plugin add file:/home/YanSui/Project/qqbot-kit/packages/plugin-fun --yes
```

或者手动写入 `qqbot.plugins.json`：

```json
{
  "plugins": ["file:/home/YanSui/Project/qqbot-kit/packages/plugin-fun"]
}
```

然后 `pnpm install` 并重启机器人。

## 测试

```bash
pnpm --filter @qqbot-kit/plugin-fun test
```

## 说明

- 所有命令均为纯本地逻辑，不访问网络。
- `/guess` 使用插件命名空间存储，TTL 10 分钟。
- 插件是进程内可信代码，未启用沙箱。
- `private: true`，不会被 `pnpm publish` 发布。
