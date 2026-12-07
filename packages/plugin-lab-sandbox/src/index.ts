import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

const state = {
  ready: false,
  messages: 0,
  raws: 0,
  effects: 0,
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const MENU = `沙箱实验室：
/sandbox-report  综合自检
/sandbox-echo <text>  命令参数
/sandbox-args <count>  zod 参数
/sandbox-storage  存储代理
/sandbox-events  事件计数
/sandbox-fetch  白名单 fetch
/sandbox-fetch-denied  非白名单 fetch
/sandbox-limits  能力边界
/sandbox-send  bot 代理发送
/sandbox-log  日志代理
/sandbox-app  ctx.app 快照`;

export default definePlugin({
  name: "@qqbot-kit/plugin-lab-sandbox",
  apply(ctx) {
    const offMessage = ctx.events.on("bot:message", () => {
      state.messages += 1;
    });
    const offRaw = ctx.events.on("bot:raw", () => {
      state.raws += 1;
    });

    ctx.effect(() => {
      offMessage();
      offRaw();
      state.effects += 1;
      ctx.logger.info("sandbox lab cleanup");
    });

    ctx.commands.register(
      defineCommand({
        name: ["sandbox", "沙箱实验室"],
        description: "沙箱能力实验室",
        cooldown: 2000,
        run: () => MENU,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-echo",
        description: "测试沙箱命令参数",
        run: (c) => {
          const text = (c.args as unknown as string[]).join(" ");
          return text ? `sandbox echo: ${text}` : "用法：/sandbox-echo <text>";
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-args",
        description: "测试沙箱 zod 参数",
        args: z.object({ count: z.coerce.number().int().min(1).max(10) }),
        run: (c) => `count=${(c.args as { count: number }).count}`,
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-storage",
        description: "测试沙箱存储代理",
        run: async () => {
          const key = "sandbox:value";
          await ctx.storage.set(key, { at: Date.now() }, 60_000);
          const value = await ctx.storage.get(key);
          const has = await ctx.storage.has(key);
          const keys = await ctx.storage.keys("sandbox:");
          const deleted = await ctx.storage.delete(key);
          return JSON.stringify({ value, has, keys, deleted }, null, 2);
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-events",
        description: "测试沙箱事件计数",
        run: () => JSON.stringify({ messages: state.messages, raws: state.raws }, null, 2),
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-fetch",
        description: "测试白名单 fetch",
        run: async () => {
          try {
            const response = await fetch("https://example.com");
            const body = await response.text();
            return `fetch ok: HTTP ${response.status}, ${body.length} bytes`;
          } catch (error) {
            return `fetch failed: ${messageOf(error)}`;
          }
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-fetch-denied",
        description: "测试非白名单 fetch",
        run: async () => {
          try {
            await fetch("https://example.org");
            return "fetch allowed (unexpected)";
          } catch (error) {
            return `fetch denied: ${messageOf(error)}`;
          }
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-limits",
        description: "测试沙箱能力边界",
        run: async (c) => {
          const checks: Record<string, string> = {};

          try {
            ctx.middleware.use(async (_ctx, next) => next());
            checks.middleware = "allowed";
          } catch (error) {
            checks.middleware = `blocked: ${messageOf(error)}`;
          }

          try {
            void (ctx.container as { resolve?: unknown }).resolve;
            checks.container = "allowed";
          } catch (error) {
            checks.container = `blocked: ${messageOf(error)}`;
          }

          try {
            ctx.provide("sandbox-test", 1);
            checks.provide = "allowed";
          } catch (error) {
            checks.provide = `blocked: ${messageOf(error)}`;
          }

          try {
            await ctx.resolve("sandbox-test");
            checks.resolve = "allowed";
          } catch (error) {
            checks.resolve = `blocked: ${messageOf(error)}`;
          }

          try {
            c.stream();
            checks.stream = "allowed";
          } catch (error) {
            checks.stream = `blocked: ${messageOf(error)}`;
          }

          try {
            if (c.replyTarget) {
              await c.bot.sendImage(c.replyTarget, { localPath: "/tmp/lab.png" });
            }
            checks.localPath = "allowed";
          } catch (error) {
            checks.localPath = `blocked: ${messageOf(error)}`;
          }

          try {
            await import("http");
            checks.bareHttp = "allowed";
          } catch (error) {
            checks.bareHttp = `blocked: ${messageOf(error)}`;
          }

          try {
            const getBuiltin = (
              process as unknown as { getBuiltinModule?: (id: string) => unknown }
            ).getBuiltinModule;
            if (typeof getBuiltin === "function") {
              getBuiltin("http");
              checks.getBuiltinHttp = "allowed";
            } else {
              checks.getBuiltinHttp = "unavailable";
            }
          } catch (error) {
            checks.getBuiltinHttp = `blocked: ${messageOf(error)}`;
          }

          return JSON.stringify(checks, null, 2);
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-send",
        description: "测试 bot 代理发送",
        run: async (c) => {
          if (!c.replyTarget) return "没有 replyTarget";
          await c.bot.sendText(c.replyTarget, "sandbox send ok");
          return { kind: "noop" };
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-log",
        description: "测试日志代理",
        run: () => {
          ctx.logger.info("sandbox lab log", { at: new Date().toISOString() });
          return "sandbox log written";
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-app",
        description: "测试 ctx.app 快照",
        run: () => JSON.stringify({ keys: Object.keys(ctx.app as object), app: ctx.app }, null, 2),
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "sandbox-report",
        description: "沙箱综合自检",
        run: async () => {
          const keys = await ctx.storage.keys();
          return [
            "sandbox report",
            `ready: ${state.ready}`,
            `messages: ${state.messages}`,
            `raws: ${state.raws}`,
            `effects: ${state.effects}`,
            `appKeys: ${JSON.stringify(Object.keys(ctx.app as object))}`,
            `storageKeys: ${JSON.stringify(keys)}`,
          ].join("\n");
        },
      }),
    );
  },
  onReady(ctx) {
    state.ready = true;
    ctx.logger.info("sandbox lab ready");
  },
  onStop(ctx) {
    ctx.logger.info("sandbox lab stopping");
  },
});
