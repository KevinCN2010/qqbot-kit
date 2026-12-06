# {{name}}

Agent 模式的 QQ 官方机器人项目。

- 单聊使用 C2C 流式消息。
- 群聊降级为普通文本。
- `src/agent/provider.ts` 是 LLM 适配器接口，默认使用 echo provider。
- `agent` 中间件预设包含引用解析、历史缓冲、上下文组装和输入中提示。
