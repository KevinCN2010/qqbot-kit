import { definePlugin } from "@qqbot-kit/core";

export default definePlugin({
  name: "welcome",
  apply(ctx) {
    ctx.events.on("bot:message", async ({ bot, message }) => {
      if (message.content.trim() === "你好") {
        await bot.sendText(message.replyTarget, "你好，我是 QQ 机器人。");
      }
    });
  },
});
