# API 覆盖

qqbot-kit 基于 QQ 开放平台 API v2。本文列出 CLI 对官方接口的覆盖情况、限制和示例。

机器可读矩阵：[`api-coverage.json`](../api-coverage.json)。

## 1. 状态说明

| 状态 | 含义 |
|---|---|
| `full` | CLI 有直接命令 |
| `sdk` | 由官方 SDK 内部自动处理 |
| `raw` | 通过 `qqbot api` 兜底 |

## 2. 消息

| 能力 | 接口 | CLI |
|---|---|---|
| 单聊消息 | `POST /v2/users/{openid}/messages` | `qqbot msg send --target c2c:<openid>` |
| 群聊消息 | `POST /v2/groups/{group_openid}/messages` | `qqbot msg send --target group:<group_openid>` |
| 频道消息 | `POST /channels/{channel_id}/messages` | `qqbot msg send --target channel:<channel_id>` |
| 频道私信 | `POST /dms/{guild_id}/messages` | `qqbot msg send --target dm:<guild_id>` |
| 单聊流式 | `POST /v2/users/{openid}/stream_messages` | `qqbot msg stream --target c2c:<openid>` |
| 撤回单聊 | `DELETE /v2/users/{openid}/messages/{id}` | `qqbot msg recall --target c2c:<openid>` |
| 撤回群聊 | `DELETE /v2/groups/{group_openid}/messages/{id}` | `qqbot msg recall --target group:<group_openid>` |
| 输入中 | - | `qqbot msg typing --target c2c:<openid>` |
| 原始消息体 | 各消息接口 | `qqbot msg raw --target ... --file body.json` |

消息类型：

```text
text / markdown / ark / embed / media / card / input-notify
```

示例：

```bash
qqbot msg send --target c2c:<openid> --content "hello"
qqbot msg send --target group:<group_openid> --type markdown --markdown "# 标题"
qqbot msg send --target c2c:<openid> --type card --card '{"type":"tuwen"}'
```

限制：

- 主动消息有额度。
- 群主动消息可能需要权限。
- Markdown 需要 `markdownSupport`。
- 流式仅 C2C。

## 3. 富媒体

| 能力 | 接口 | CLI |
|---|---|---|
| 单聊上传 | `POST /v2/users/{openid}/files` | `qqbot media upload --target c2c:<openid>` |
| 群聊上传 | `POST /v2/groups/{group_openid}/files` | `qqbot media upload --target group:<group_openid>` |
| 分片上传 | `upload_prepare` / `upload_part_finish` | SDK 自动处理 |
| 发送媒体 | 消息接口 | `qqbot media send` |

类型：

```text
image / video / voice / file
```

示例：

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "请查收"
```

限制：

- 大于 5 MB 自动分片。
- 平台有大小/日额度。
- 频道富媒体受官方接口限制。

## 4. 菜单、面板、交互

| 能力 | 接口 | CLI |
|---|---|---|
| 查询菜单 | `GET /v2/menu` | `qqbot menu get` |
| 设置菜单 | `PUT /v2/menu` | `qqbot menu set --file menu.json` |
| 清空菜单 | `PUT /v2/menu` | `qqbot menu clear` |
| 导出菜单 | `GET /v2/menu` | `qqbot menu export` |
| 面板列表 | `GET /v2/panels` | `qqbot panel list` |
| 面板详情 | `GET /v2/panels/{id}` | `qqbot panel get` |
| 创建面板 | `POST /v2/panels` | `qqbot panel create` |
| 修改面板 | `PUT /v2/panels/{id}` | `qqbot panel update` |
| 删除面板 | `DELETE /v2/panels/{id}` | `qqbot panel delete` |
| 面板目标 | `PUT /v2/panels/{id}/target` | `qqbot panel target` |
| 交互确认 | `PUT /interactions/{id}` | `qqbot interaction ack` |

菜单仅 C2C 全局菜单。

## 5. 频道

| 能力 | 接口 | CLI |
|---|---|---|
| 频道列表 | `GET /users/@me/guilds` | `qqbot guild list` |
| 频道详情 | `GET /guilds/{guild_id}` | `qqbot guild info` |
| 子频道列表 | `GET /guilds/{guild_id}/channels` | `qqbot guild channels` |
| 子频道详情 | `GET /channels/{channel_id}` | `qqbot guild channel` |
| 创建子频道 | `POST /guilds/{guild_id}/channels` | `qqbot guild channel-admin create` |
| 修改子频道 | `PATCH /channels/{channel_id}` | `qqbot guild channel-admin update` |
| 删除子频道 | `DELETE /channels/{channel_id}` | `qqbot guild channel-admin delete` |

频道接口需要私域能力和管理员权限。

## 6. 机器人、用户

| 能力 | 接口 | CLI |
|---|---|---|
| 机器人信息 | `GET /users/@me` | `qqbot bot me` |
| 机器人频道 | `GET /users/@me/guilds` | `qqbot bot guilds` |
| 网关 | `GET /gateway` | `qqbot bot verify` / `qqbot listen` |
| 分享链接 | `POST /v2/generate_url_link` | `qqbot bot share` |
| 用户信息 | `GET /v2/users/{openid}/info` | `qqbot user info` |

## 7. 群

| 能力 | 接口 | CLI | 权限 |
|---|---|---|---|
| 群信息 | `GET /v2/groups/{group_openid}/info` | `qqbot group info` | 内邀白名单 |
| 群状态 | `GET /v2/groups/{group_openid}/bot_state` | `qqbot group state` | 内邀白名单 |
| 群成员 | `GET /v2/groups/{group_openid}/members` | `qqbot group members` | 内邀白名单 |
| 群成员详情 | `GET /v2/groups/{group_openid}/members/{member_openid}` | `qqbot group member` | 内邀白名单 |
| 批量移除 | `POST /v2/groups/{group_openid}/batch_remove_members` | `qqbot group remove-members` | - |
| 入群申请 | `GET /v2/groups/{group_openid}/join_request_list` | `qqbot group join-requests` | - |
| 审批 | `POST /v2/groups/{group_openid}/approval_join_request/{member_openid}` | `qqbot group approve` | - |
| 自动审批策略 | `/v2/groups/join_approval_strategy` | `qqbot group join-strategy` | - |
| 黑名单 | `/v2/groups/{group_openid}/member_blacklist` | `qqbot group blacklist` | 内邀白名单 |
| 禁言 | `/v2/groups/{group_openid}/restrict_chat_setting` | `qqbot group mute` | - |

错误码 `11253` 表示接口需要内邀白名单。

## 8. 事件

### 传输

- WebSocket：支持。
- Webhook：当前版本不支持。

### 调试

```bash
qqbot listen
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
qqbot listen --raw
qqbot listen --ndjson
```

### 常见事件

```text
C2C_MESSAGE_CREATE
GROUP_AT_MESSAGE_CREATE
GROUP_MESSAGE_CREATE
AT_MESSAGE_CREATE
DIRECT_MESSAGE_CREATE
INTERACTION_CREATE
FRIEND_ADD
FRIEND_DEL
GROUP_ADD_ROBOT
GROUP_DEL_ROBOT
GROUP_JOIN_REQUEST
GUILD_CREATE
CHANNEL_CREATE
```

SDK 事件：

```text
ready
resumed
disconnected
connection
error
message
interaction
rawEvent
```

## 9. 原始 API

任何未封装接口都可以用：

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api PATCH /v2/panels/<id> --body '{"name":"新名字"}'
qqbot api DELETE /v2/panels/<id>
```

选项：

```text
--query key=value   可重复
--body <json>
--file <path>
--dry-run
```

## 10. 限制

| 限制 | 说明 |
|---|---|
| 创建机器人 | 官方未开放 API，只能网页创建 |
| Webhook | 当前不支持 |
| 群接口 | 部分需要内邀白名单 |
| 频道接口 | 需要私域能力 |
| 主动消息 | 额度/用户设置 |
| 群主动图片 | 可能 `40034105` |
| 频道富媒体 | 官方接口限制 |
| 语音 | 依赖 ffmpeg/silk |
| 菜单 | 仅 C2C |

## 11. 更新矩阵

`docs/api-coverage.json` 包含：

- `version`
- `updatedAt`
- `sources`
- `notes`
- `endpoints`
- `events`

新增接口时：

1. 在 CLI 中实现命令。
2. 更新 JSON 的 `endpoints`。
3. 更新本页表格。
4. 增加测试或 e2e 验证。

## 12. 相关文档

- [CLI 参考](./cli.md)
- [使用指南](./usage.md)
- [运行时 API](./runtime.md)
- [插件开发](./plugin-development/README.md)
