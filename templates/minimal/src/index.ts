import { QQBot } from "@tencent-connect/qqbot-nodejs";

const appId = process.env.QQBOT_APP_ID;
const appSecret = process.env.QQBOT_APP_SECRET;
if (!appId || !appSecret) {
  throw new Error("请设置 QQBOT_APP_ID / QQBOT_APP_SECRET，或使用 qqbot project link 写入 .env.local");
}

const bot = new QQBot({
  appId,
  appSecret,
  logger: console,
  baseUrl: process.env.QQBOT_SANDBOX === "true" ? "https://sandbox.api.sgroup.qq.com" : undefined,
});

bot.on("message", async (_ctx, message) => {
  await bot.sendText(message.replyTarget, `Echo: ${message.content}`);
});

process.once("SIGINT", () => bot.stop());
process.once("SIGTERM", () => bot.stop());

await bot.start();
