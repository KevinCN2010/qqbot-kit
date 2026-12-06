import { definePlugin, parseTarget } from "@qqbot-kit/core";
import type { QQBot } from "@qqbot-kit/core";
import { Cron } from "croner";
import { z } from "zod";

const jobSchema = z.object({
  name: z.string(),
  cron: z.string(),
  bot: z.string().optional(),
  target: z.string(),
  content: z.string(),
  enabled: z.boolean().default(true),
});

interface AppShape {
  bots?: Array<{ config?: { alias?: string }; bot: QQBot }>;
}

interface JobConfig {
  name: string;
  cron: string;
  bot?: string;
  target: string;
  content: string;
  enabled: boolean;
}

const starters = new WeakMap<object, () => void>();

export default definePlugin({
  name: "@qqbot-kit/plugin-scheduler",
  configSchema: z.object({
    timezone: z.string().default("Asia/Shanghai"),
    jobs: z.array(jobSchema).default([]),
  }),
  apply(ctx, config) {
    const timezone = String(config.timezone ?? "Asia/Shanghai");
    const jobs = (config.jobs as JobConfig[] | undefined) ?? [];
    const running: Cron[] = [];

    const send = async (job: JobConfig) => {
      const app = ctx.app as AppShape;
      const runtime = job.bot
        ? app.bots?.find((item) => item.config?.alias === job.bot)
        : app.bots?.[0];
      if (!runtime) {
        ctx.logger.warn?.("scheduler target bot not found", { job: job.name, bot: job.bot });
        return;
      }
      const target = parseTarget(job.target);
      if (target.scope === "c2c" || target.scope === "group") {
        await runtime.bot.sendText({ scope: target.scope, targetId: target.id }, job.content);
      } else if (target.scope === "channel") {
        await runtime.bot.sendChannelMessage(target.id, job.content);
      } else {
        await runtime.bot.sendDmMessage(target.id, job.content);
      }
    };

    starters.set(ctx, () => {
      for (const job of jobs) {
        if (!job.enabled) continue;
        const cron = new Cron(job.cron, { timezone, protect: true }, async () => {
          try {
            await send(job);
          } catch (error) {
            ctx.logger.error("scheduler job failed", {
              job: job.name,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        });
        running.push(cron);
        ctx.logger.info("scheduler job registered", { job: job.name, cron: job.cron });
      }
    });

    ctx.effect(() => {
      for (const cron of running) cron.stop();
      starters.delete(ctx);
    });
  },
  onReady(ctx) {
    starters.get(ctx)?.();
  },
});
