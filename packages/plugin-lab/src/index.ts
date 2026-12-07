import { defineCommand, definePlugin, token } from "@qqbot-kit/core";
import { z } from "zod";
import { LAB_SERVICE, type LabService } from "./service.js";

const configSchema = z.object({
  greeting: z.string().default("lab ready"),
  owners: z.array(z.string()).default([]),
});

type LabConfig = z.infer<typeof configSchema>;

const state = {
  readyAt: undefined as string | undefined,
  stopping: false,
  effects: 0,
  middlewareRuns: 0,
  messages: 0,
  raws: 0,
  interactions: 0,
};

export function resetLabState(): void {
  state.readyAt = undefined;
  state.stopping = false;
  state.effects = 0;
  state.middlewareRuns = 0;
  state.messages = 0;
  state.raws = 0;
  state.interactions = 0;
}

const LAB_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAZUlEQVR42u3QQREAAAQAMIX0E1Ercjh7rMAiq+ezECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAu5bA+XCO2ymPW0AAAAASUVORK5CYII=",
  "base64",
);

const MENU = `插件实验室：
/lab-report  综合自检
/lab-echo <text>  参数与回复
/lab-options [--times 3] [--upper]  选项解析
/lab-auth  权限检查
/lab-cooldown  冷却检查
/lab-storage  插件存储 get/set/has/keys/delete
/lab-ttl  存储 TTL
/lab-service  DI 服务
/lab-config  插件配置
/lab-context  消息与容器上下文
/lab-events  事件计数
/lab-middleware  中间件标记
/lab-lifecycle  生命周期状态
/lab-image  发送图片
/lab-file  发送文件
/lab-markdown  发送 Markdown
/lab-stream  C2C 流式消息
/lab-send  c.send
/lab-error  故意抛错
/lab-bad-args  参数校验失败`;

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export default definePlugin({
  name: "@qqbot-kit/plugin-lab",
  provide: [LAB_SERVICE],
  configSchema,
  apply(ctx, rawConfig) {
    const config = configSchema.parse(rawConfig) as LabConfig;

    ctx.provide(LAB_SERVICE, {
      ping: () => "pong from lab-service",
      add: (a: number, b: number) => a + b,
    } satisfies LabService);

    ctx.middleware.use(async (c, next) => {
      state.middlewareRuns += 1;
      c.state.labMiddleware = ((c.state.labMiddleware as number | undefined) ?? 0) + 1;
      await next();
    });

    const offMessage = ctx.events.on("bot:message", () => {
      state.messages += 1;
    });
    const offRaw = ctx.events.on("bot:raw", () => {
      state.raws += 1;
    });
    const offInteraction = ctx.events.on("bot:interaction", () => {
      state.interactions += 1;
    });

    ctx.effect(() => {
      offMessage();
      offRaw();
      offInteraction();
      state.effects += 1;
    });

    ctx.commands.register(
      defineCommand({
        name: ["lab", "实验室"],
        description: "插件能力实验室",
        cooldown: 2000,
        run: () => MENU,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-echo",
        description: "测试位置参数与自动回复",
        usage: "<text>",
        args: z.object({ text: z.string().min(1) }),
        run: (c) => `${config.greeting}: ${c.args.text}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-options",
        description: "测试选项解析",
        usage: "[--times 3] [--upper]",
        options: z.object({
          times: z.coerce.number().int().min(1).max(5).default(1),
          upper: z.coerce.boolean().default(false),
        }),
        run: (c) => {
          const text = "lab-options";
          return Array.from({ length: c.options.times }, () =>
            c.options.upper ? text.toUpperCase() : text,
          ).join("\n");
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-auth",
        description: "测试 authorize",
        authorize: (c) => {
          if (config.owners.length === 0) return true;
          return config.owners.includes(c.message.senderId)
            ? true
            : "lab: 无权限（senderId 不在 owners 中）";
        },
        run: () => "lab-auth ok",
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-cooldown",
        description: "测试冷却",
        cooldown: 3000,
        run: () => `lab-cooldown ok at ${new Date().toISOString()}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-storage",
        description: "测试插件存储",
        run: async (c) => {
          const key = `lab:${c.message.senderId}`;
          await ctx.storage.set(key, { at: Date.now() }, 1000);
          const value = await ctx.storage.get(key);
          const has = await ctx.storage.has(key);
          const keys = await ctx.storage.keys("lab:");
          const deleted = await ctx.storage.delete(key);
          const after = await ctx.storage.has(key);
          return json({ value, has, keys, deleted, after });
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-ttl",
        description: "测试存储 TTL",
        run: async () => {
          await ctx.storage.set("lab:ttl", "alive", 200);
          await new Promise((resolve) => setTimeout(resolve, 400));
          const value = await ctx.storage.get("lab:ttl");
          return `ttl after 400ms: ${value ?? "expired"}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-service",
        description: "测试 DI 服务",
        run: async () => {
          const service = await ctx.resolve<LabService>(LAB_SERVICE);
          return `ping=${service.ping()} add=${service.add(2, 3)}`;
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-config",
        description: "测试插件配置",
        run: () => json(config),
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-context",
        description: "测试消息与容器上下文",
        run: async (c) => {
          const app = ctx.app as { bots?: Array<{ config?: { alias?: string } }> };
          return json({
            kind: c.message.kind,
            senderId: c.message.senderId,
            senderName: c.message.senderName,
            groupOpenid: c.message.groupOpenid,
            channelId: c.message.channelId,
            guildId: c.message.guildId,
            replyTarget: c.replyTarget,
            appBots: app.bots?.map((bot) => bot.config?.alias),
            hasServiceInPluginContainer: ctx.container.has(token(LAB_SERVICE)),
            hasServiceInCommandContainer: c.services?.has(token(LAB_SERVICE)),
            pluginStorageKeys: await ctx.storage.keys(),
            commandStorageKeys: await c.storage?.keys(),
          });
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-events",
        description: "测试事件订阅计数",
        run: () => json({ messages: state.messages, raws: state.raws, interactions: state.interactions }),
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-middleware",
        description: "测试中间件标记",
        run: (c) => `middleware runs for this message: ${c.state.labMiddleware ?? 0}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-lifecycle",
        description: "测试生命周期状态",
        run: () =>
          json({
            readyAt: state.readyAt,
            stopping: state.stopping,
            effects: state.effects,
            middlewareRuns: state.middlewareRuns,
          }),
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-image",
        description: "测试发送图片",
        run: async (c) => {
          if (!c.replyTarget) return "没有 replyTarget";
          try {
            await c.bot.sendImage(c.replyTarget, { buffer: LAB_PNG }, { content: "lab image" });
            return { kind: "noop" };
          } catch (error) {
            return `image failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-file",
        description: "测试发送文件",
        run: async (c) => {
          if (!c.replyTarget) return "没有 replyTarget";
          try {
            await c.bot.sendFile(
              c.replyTarget,
              { buffer: Buffer.from("lab file\n") },
              { fileName: "lab.txt", content: "lab file" },
            );
            return { kind: "noop" };
          } catch (error) {
            return `file failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-markdown",
        description: "测试发送 Markdown",
        run: async (c) => {
          if (!c.replyTarget) return "没有 replyTarget";
          try {
            await c.bot.sendMarkdown(c.replyTarget, "# Lab\n\nmarkdown ok");
            return { kind: "noop" };
          } catch (error) {
            return `markdown failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-stream",
        description: "测试 C2C 流式消息",
        run: async (c) => {
          if (c.message.kind !== "c2c") return "仅支持私聊";
          const stream = c.stream();
          await stream.update("lab ");
          await stream.update("stream");
          await stream.complete();
          return { kind: "noop" };
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-send",
        description: "测试 c.send",
        run: async (c) => {
          await c.send("lab send ok");
          return { kind: "noop" };
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-error",
        description: "故意抛错",
        run: () => {
          throw new Error("lab intentional error");
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-bad-args",
        description: "测试参数校验失败",
        args: z.object({ count: z.coerce.number().int().min(1) }),
        run: (c) => `count=${c.args.count}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "lab-report",
        description: "综合自检报告",
        run: async (c) => {
          const service = await ctx.resolve<LabService>(LAB_SERVICE);
          return [
            "lab report",
            `greeting: ${config.greeting}`,
            `readyAt: ${state.readyAt ?? "not ready"}`,
            `effects: ${state.effects}`,
            `middlewareRuns: ${state.middlewareRuns}`,
            `messages: ${state.messages}`,
            `raws: ${state.raws}`,
            `interactions: ${state.interactions}`,
            `service: ${service.ping()} / ${service.add(1, 2)}`,
            `replyTarget: ${JSON.stringify(c.replyTarget)}`,
            `pluginStorageKeys: ${JSON.stringify(await ctx.storage.keys())}`,
          ].join("\n");
        },
      }),
    );
  },
  onReady() {
    state.readyAt = new Date().toISOString();
  },
  onStop() {
    state.stopping = true;
  },
});
