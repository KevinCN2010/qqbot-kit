import { defineCommand } from "@qqbot-kit/core";

export default defineCommand({
  name: "ping",
  description: "健康检查",
  async run(ctx) {
    await ctx.reply("pong");
  },
});
