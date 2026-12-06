import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";
import { fetchBingImage, type BingImage } from "./bing.js";

const configSchema = z.object({
  market: z.string().default("zh-CN"),
  resolution: z.enum(["1920x1080", "UHD"]).default("1920x1080"),
  caption: z.boolean().default(true),
});

type PluginConfig = z.infer<typeof configSchema>;

interface CacheEntry {
  date: string;
  image: BingImage;
}

const cache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<BingImage>>();

function beijingDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
}

function cacheKey(config: PluginConfig): string {
  return `${config.market}:${config.resolution}`;
}

async function getDailyImage(config: PluginConfig): Promise<BingImage> {
  const key = cacheKey(config);
  const today = beijingDate();
  const cached = cache.get(key);
  if (cached?.date === today) return cached.image;

  const running = pending.get(key);
  if (running) return running;

  const task = fetchBingImage({
    market: config.market,
    resolution: config.resolution,
  })
    .then((image) => {
      cache.set(key, { date: today, image });
      return image;
    })
    .finally(() => {
      pending.delete(key);
    });

  pending.set(key, task);
  return task;
}

function captionFor(image: BingImage): string | undefined {
  return [image.title, image.copyright].filter(Boolean).join("\n") || undefined;
}

export default definePlugin({
  name: "@qqbot-kit/plugin-bing-image",
  configSchema,
  apply(ctx, rawConfig) {
    const config = configSchema.parse(rawConfig);

    ctx.commands.register(
      defineCommand({
        name: "image",
        aliases: ["bing", "壁纸", "每日壁纸"],
        description: "返回每日 Bing 壁纸",
        async run(commandCtx) {
          if (!commandCtx.replyTarget) {
            await commandCtx.reply("该命令仅支持单聊或群聊。");
            return;
          }

          try {
            const image = await getDailyImage(config);
            const content = config.caption ? captionFor(image) : undefined;
            await commandCtx.bot.sendImage(commandCtx.replyTarget, { buffer: image.buffer }, { content });
            ctx.logger.info("bing image sent", {
              date: image.date,
              bytes: image.buffer.length,
              market: config.market,
              resolution: config.resolution,
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            ctx.logger.error("bing image failed", { error: message });
            await commandCtx.reply(`获取 Bing 壁纸失败：${message}`);
          }
        },
      }),
    );
  },
});
