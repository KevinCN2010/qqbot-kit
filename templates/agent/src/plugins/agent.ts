import { definePlugin } from "@qqbot-kit/core";
import { echoProvider } from "../agent/provider.js";

export default definePlugin({
  name: "agent",
  apply(ctx) {
    ctx.events.on("bot:message", async ({ bot, message }) => {
      const content = message.content.trim();
      if (!content || content.startsWith("/")) return;

      if (message.replyTarget.scope === "c2c") {
        const stream = bot.openStream({ target: message.replyTarget, throttleMs: 300 });
        for await (const partial of echoProvider.stream(content)) {
          await stream.update(partial);
        }
        await stream.complete();
        return;
      }

      let full = "";
      for await (const partial of echoProvider.stream(content)) {
        full = partial;
      }
      await bot.sendText(message.replyTarget, full);
    });
  },
});
