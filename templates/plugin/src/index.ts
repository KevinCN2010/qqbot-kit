import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

export default definePlugin({
  name: "{{name}}",
  configSchema: z.object({
    greeting: z.string().default("你好"),
  }),
  apply(ctx, config) {
    ctx.commands.register(
      defineCommand({
        name: "hello",
        description: "示例命令",
        async run(c) {
          await c.reply(`${String(config.greeting)}，${c.message.senderName ?? "朋友"}`);
        },
      }),
    );
  },
});
