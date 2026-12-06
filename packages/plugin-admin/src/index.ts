import { defineCommand, definePlugin } from "@qqbot-kit/core";
import { z } from "zod";

interface AppShape {
  bots?: Array<{ config?: { alias?: string }; ready?: boolean; bot?: { connectionState?: string; ping?: number } }>;
  loadedPlugins?: Array<{ name: string; version?: string; enabled: boolean }>;
  commands?: { list(): Array<{ name: string | string[] }> };
}

export default definePlugin({
  name: "@qqbot-kit/plugin-admin",
  configSchema: z.object({
    owners: z.array(z.string()).default([]),
  }),
  apply(ctx, config) {
    const owners = new Set((config.owners as string[] | undefined) ?? []);
    const app = ctx.app as AppShape;

    const authorize = (senderId: string): boolean | string => {
      if (owners.size === 0) return "未配置 admin.owners，管理命令已禁用。";
      if (!owners.has(senderId)) return "无权限执行管理命令。";
      return true;
    };

    ctx.commands.register(
      defineCommand({
        name: "admin-ping",
        description: "管理命令健康检查",
        authorize: (c) => authorize(c.message.senderId),
        run: () => "pong",
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "admin-status",
        description: "查看机器人与连接状态",
        authorize: (c) => authorize(c.message.senderId),
        run: () => {
          const bots = app.bots ?? [];
          if (bots.length === 0) return "没有运行中的机器人。";
          return bots
            .map((runtime) => {
              const alias = runtime.config?.alias ?? "-";
              const state = runtime.bot?.connectionState ?? (runtime.ready ? "connected" : "idle");
              const ping = runtime.bot?.ping ?? -1;
              return `${alias}: ${state}${ping >= 0 ? ` (${ping}ms)` : ""}`;
            })
            .join("\n");
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "admin-plugins",
        description: "列出已加载插件",
        authorize: (c) => authorize(c.message.senderId),
        run: () => {
          const plugins = app.loadedPlugins ?? [];
          if (plugins.length === 0) return "没有已加载插件。";
          return plugins
            .map((plugin) => `${plugin.enabled ? "启用" : "禁用"} ${plugin.name}${plugin.version ? `@${plugin.version}` : ""}`)
            .join("\n");
        },
      }),
    );

    ctx.commands.register(
      defineCommand({
        name: "admin-commands",
        description: "列出已注册命令",
        authorize: (c) => authorize(c.message.senderId),
        run: () => {
          const commands = app.commands?.list() ?? [];
          return commands
            .map((command) => (Array.isArray(command.name) ? command.name[0] : command.name))
            .filter(Boolean)
            .join(", ");
        },
      }),
    );
  },
});
