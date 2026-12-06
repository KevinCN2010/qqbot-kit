# @qqbot-kit/testing

qqbot-kit 测试工具。

```ts
import { runCommand } from "@qqbot-kit/testing";

const { replies } = await runCommand(app.commands, "/ping");
```

提供 mock bot、消息工厂、命令执行器、`MockApi`。
