# API Coverage

qqbot-kit is built on QQ Open Platform API v2. This page lists CLI coverage, limitations, and examples.

Machine-readable matrix: [`api-coverage.json`](../api-coverage.json).

## 1. Status

| Status | Meaning |
|---|---|
| `full` | Direct CLI command |
| `sdk` | Handled by the official SDK |
| `raw` | Use `qqbot api` |

## 2. Messages

| Capability | Endpoint | CLI |
|---|---|---|
| Direct message | `POST /v2/users/{openid}/messages` | `qqbot msg send --target c2c:<openid>` |
| Group message | `POST /v2/groups/{group_openid}/messages` | `qqbot msg send --target group:<group_openid>` |
| Channel message | `POST /channels/{channel_id}/messages` | `qqbot msg send --target channel:<channel_id>` |
| Channel DM | `POST /dms/{guild_id}/messages` | `qqbot msg send --target dm:<guild_id>` |
| C2C streaming | `POST /v2/users/{openid}/stream_messages` | `qqbot msg stream --target c2c:<openid>` |
| Recall C2C | `DELETE /v2/users/{openid}/messages/{id}` | `qqbot msg recall --target c2c:<openid>` |
| Recall group | `DELETE /v2/groups/{group_openid}/messages/{id}` | `qqbot msg recall --target group:<group_openid>` |
| Typing | - | `qqbot msg typing --target c2c:<openid>` |
| Raw body | Message endpoints | `qqbot msg raw --target ... --file body.json` |

Types: `text`, `markdown`, `ark`, `embed`, `media`, `card`, `input-notify`.

```bash
qqbot msg send --target c2c:<openid> --content "hello"
qqbot msg send --target group:<group_openid> --type markdown --markdown "# Title"
qqbot msg send --target c2c:<openid> --type card --card '{"type":"tuwen"}'
```

Limits: proactive quotas, group proactive permissions, `markdownSupport`, C2C-only streaming.

## 3. Media

| Capability | Endpoint | CLI |
|---|---|---|
| C2C upload | `POST /v2/users/{openid}/files` | `qqbot media upload --target c2c:<openid>` |
| Group upload | `POST /v2/groups/{group_openid}/files` | `qqbot media upload --target group:<group_openid>` |
| Chunked upload | `upload_prepare` / `upload_part_finish` | SDK |
| Send media | Message endpoints | `qqbot media send` |

```bash
qqbot media upload --target c2c:<openid> --type image --file cat.jpg
qqbot media send --target group:<group_openid> --type file --file report.pdf --content "See attached"
```

Limits: chunking over 5 MB, size/daily quotas, channel media restrictions.

## 4. Menus, panels, interactions

| Capability | Endpoint | CLI |
|---|---|---|
| Get menu | `GET /v2/menu` | `qqbot menu get` |
| Set menu | `PUT /v2/menu` | `qqbot menu set --file menu.json` |
| Clear menu | `PUT /v2/menu` | `qqbot menu clear` |
| Export menu | `GET /v2/menu` | `qqbot menu export` |
| List panels | `GET /v2/panels` | `qqbot panel list` |
| Get panel | `GET /v2/panels/{id}` | `qqbot panel get` |
| Create panel | `POST /v2/panels` | `qqbot panel create` |
| Update panel | `PUT /v2/panels/{id}` | `qqbot panel update` |
| Delete panel | `DELETE /v2/panels/{id}` | `qqbot panel delete` |
| Panel target | `PUT /v2/panels/{id}/target` | `qqbot panel target` |
| Interaction ack | `PUT /interactions/{id}` | `qqbot interaction ack` |

Menus are C2C global menus only.

## 5. Guilds

| Capability | Endpoint | CLI |
|---|---|---|
| Guild list | `GET /users/@me/guilds` | `qqbot guild list` |
| Guild info | `GET /guilds/{guild_id}` | `qqbot guild info` |
| Channels | `GET /guilds/{guild_id}/channels` | `qqbot guild channels` |
| Channel info | `GET /channels/{channel_id}` | `qqbot guild channel` |
| Create channel | `POST /guilds/{guild_id}/channels` | `qqbot guild channel-admin create` |
| Update channel | `PATCH /channels/{channel_id}` | `qqbot guild channel-admin update` |
| Delete channel | `DELETE /channels/{channel_id}` | `qqbot guild channel-admin delete` |

Guild APIs require private-domain capability and admin permission.

## 6. Bot and user

| Capability | Endpoint | CLI |
|---|---|---|
| Bot info | `GET /users/@me` | `qqbot bot me` |
| Bot guilds | `GET /users/@me/guilds` | `qqbot bot guilds` |
| Gateway | `GET /gateway` | `qqbot bot verify` / `qqbot listen` |
| Share link | `POST /v2/generate_url_link` | `qqbot bot share` |
| User info | `GET /v2/users/{openid}/info` | `qqbot user info` |

## 7. Groups

| Capability | Endpoint | CLI | Permission |
|---|---|---|---|
| Group info | `GET /v2/groups/{group_openid}/info` | `qqbot group info` | Invite-only |
| Bot state | `GET /v2/groups/{group_openid}/bot_state` | `qqbot group state` | Invite-only |
| Members | `GET /v2/groups/{group_openid}/members` | `qqbot group members` | Invite-only |
| Member info | `GET /v2/groups/{group_openid}/members/{member_openid}` | `qqbot group member` | Invite-only |
| Batch remove | `POST /v2/groups/{group_openid}/batch_remove_members` | `qqbot group remove-members` | - |
| Join requests | `GET /v2/groups/{group_openid}/join_request_list` | `qqbot group join-requests` | - |
| Approve | `POST /v2/groups/{group_openid}/approval_join_request/{member_openid}` | `qqbot group approve` | - |
| Join strategy | `/v2/groups/join_approval_strategy` | `qqbot group join-strategy` | - |
| Blacklist | `/v2/groups/{group_openid}/member_blacklist` | `qqbot group blacklist` | Invite-only |
| Mute | `/v2/groups/{group_openid}/restrict_chat_setting` | `qqbot group mute` | - |

`11253` means the API is invite-only.

## 8. Events

Transport:

- WebSocket: supported.
- Webhook: not supported.

```bash
qqbot listen
qqbot listen --events C2C_MESSAGE_CREATE,GROUP_AT_MESSAGE_CREATE
qqbot listen --raw
qqbot listen --ndjson
```

Common events:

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

SDK events: `ready`, `resumed`, `disconnected`, `connection`, `error`, `message`, `interaction`, `rawEvent`.

## 9. Raw API

```bash
qqbot api GET /users/@me
qqbot api POST /v2/groups/join_approval_strategy --file body.json
qqbot api PATCH /v2/panels/<id> --body '{"name":"New name"}'
qqbot api DELETE /v2/panels/<id>
```

Options: `--query`, `--body`, `--file`, `--dry-run`.

## 10. Limits

| Limit | Notes |
|---|---|
| Bot creation | No public API; use the console |
| Webhook | Not supported |
| Group APIs | Some invite-only |
| Guild APIs | Private-domain capability |
| Proactive messages | Quotas/user settings |
| Group proactive images | May return `40034105` |
| Channel media | Official API limits |
| Voice | ffmpeg/silk |
| Menus | C2C only |

## 11. Updating the matrix

`docs/api-coverage.json` contains `version`, `updatedAt`, `sources`, `notes`, `endpoints`, and `events`.

When adding an endpoint:

1. Implement the CLI command.
2. Update the JSON `endpoints`.
3. Update this page.
4. Add tests or e2e verification.

## 12. Related

- [CLI reference](./cli.md)
- [Usage](./usage.md)
- [Runtime API](./runtime.md)
- [Plugin development](./plugin-development/README.md)
