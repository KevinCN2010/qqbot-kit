import type { Command } from "commander";
import { parseTarget, type Target } from "@qqbot-kit/core";
import {
  createBotContext,
  globalOptions,
  resolveCwd,
  type GlobalOptions,
} from "../context.js";
import { entrySpec, readManifest, splitSpec, writeManifest } from "../plugin-lock.js";
import {
  CliError,
  handleCliError,
  printJson,
  printSuccess,
  printTable,
  printWarn,
} from "../output.js";

const PLUGIN_NAME = "@qqbot-kit/plugin-scheduler";

interface SchedulerJob {
  name: string;
  cron: string;
  target: string;
  content: string;
  enabled: boolean;
  bot?: string;
}

function jobsOf(manifest: Awaited<ReturnType<typeof readManifest>>): SchedulerJob[] {
  const options = manifest.options?.[PLUGIN_NAME];
  const jobs = options?.jobs;
  return Array.isArray(jobs) ? (jobs as SchedulerJob[]) : [];
}

function setJobs(
  manifest: Awaited<ReturnType<typeof readManifest>>,
  jobs: SchedulerJob[],
): void {
  manifest.options = manifest.options ?? {};
  manifest.options[PLUGIN_NAME] = {
    ...(manifest.options[PLUGIN_NAME] ?? {}),
    jobs,
  };
}

function ensurePlugin(manifest: Awaited<ReturnType<typeof readManifest>>): void {
  const present = manifest.plugins.some(
    (entry) => splitSpec(entrySpec(entry)).name === PLUGIN_NAME,
  );
  if (!present) {
    throw new CliError(
      `项目未安装 ${PLUGIN_NAME}。先运行：qqbot plugin add ${PLUGIN_NAME} --yes`,
      "USAGE",
    );
  }
}

function findJob(jobs: SchedulerJob[], name: string): SchedulerJob {
  const job = jobs.find((item) => item.name === name);
  if (!job) throw new CliError(`未找到任务：${name}`, "NOT_FOUND");
  return job;
}

function formatTarget(target: Target): string {
  return `${target.scope}:${target.id}`;
}

async function runJob(command: Command, globals: GlobalOptions, job: SchedulerJob): Promise<void> {
  const target = parseTarget(job.target);
  const context = await createBotContext(
    command,
    job.bot ? { ...globals, bot: job.bot } : globals,
  );
  if (target.scope === "c2c" || target.scope === "group") {
    await context.bot.sendText({ scope: target.scope, targetId: target.id }, job.content);
  } else if (target.scope === "channel") {
    await context.bot.sendChannelMessage(target.id, job.content);
  } else {
    await context.bot.sendDmMessage(target.id, job.content);
  }
}

export function registerSchedulerCommands(program: Command): void {
  const scheduler = program.command("scheduler").description("管理 scheduler 插件任务");

  scheduler
    .command("list")
    .description("列出定时任务")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const manifest = await readManifest(cwd);
        ensurePlugin(manifest);
        const jobs = jobsOf(manifest);
        if (globals.json) printJson({ ok: true, data: jobs });
        else
          printTable(
            ["名称", "Cron", "目标", "状态", "Bot"],
            jobs.map((job) => [job.name, job.cron, job.target, job.enabled ? "启用" : "禁用", job.bot ?? "-"]),
          );
      } catch (error) {
        handleCliError(error);
      }
    });

  scheduler
    .command("add")
    .description("新增定时任务")
    .requiredOption("--name <name>", "任务名")
    .requiredOption("--cron <expr>", "cron 表达式")
    .requiredOption("--target <target>", "c2c:<openid> | group:<openid> | channel:<id> | dm:<id>")
    .requiredOption("--content <text>", "发送内容")
    .option("--bot <alias>", "指定机器人别名")
    .option("--disabled", "创建为禁用状态")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const target = parseTarget(options.target);
        const manifest = await readManifest(cwd);
        ensurePlugin(manifest);
        const jobs = jobsOf(manifest);
        if (jobs.some((job) => job.name === options.name)) {
          throw new CliError(`任务已存在：${options.name}`, "CONFLICT");
        }
        const job: SchedulerJob = {
          name: String(options.name),
          cron: String(options.cron),
          target: formatTarget(target),
          content: String(options.content),
          enabled: options.disabled ? false : true,
          bot: options.bot,
        };
        jobs.push(job);
        setJobs(manifest, jobs);
        await writeManifest(cwd, manifest);
        if (globals.json) printJson({ ok: true, data: job });
        else {
          printSuccess(`已添加任务 ${job.name}`);
          printWarn("重启机器人后任务才会生效。");
        }
      } catch (error) {
        handleCliError(error);
      }
    });

  scheduler
    .command("remove <name>")
    .description("删除定时任务")
    .action(async (name: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const manifest = await readManifest(cwd);
        ensurePlugin(manifest);
        const jobs = jobsOf(manifest);
        findJob(jobs, name);
        setJobs(manifest, jobs.filter((job) => job.name !== name));
        await writeManifest(cwd, manifest);
        if (globals.json) printJson({ ok: true, data: { name } });
        else {
          printSuccess(`已删除任务 ${name}`);
          printWarn("重启机器人后生效。");
        }
      } catch (error) {
        handleCliError(error);
      }
    });

  for (const action of ["enable", "disable"] as const) {
    scheduler
      .command(`${action} <name>`)
      .description(action === "enable" ? "启用任务" : "禁用任务")
      .action(async (name: string, _options, command: Command) => {
        const globals = globalOptions(command);
        try {
          const cwd = resolveCwd(globals);
          const manifest = await readManifest(cwd);
          ensurePlugin(manifest);
          const jobs = jobsOf(manifest);
          const job = findJob(jobs, name);
          job.enabled = action === "enable";
          setJobs(manifest, jobs);
          await writeManifest(cwd, manifest);
          if (globals.json) printJson({ ok: true, data: job });
          else {
            printSuccess(`${action === "enable" ? "已启用" : "已禁用"}任务 ${name}`);
            printWarn("重启机器人后生效。");
          }
        } catch (error) {
          handleCliError(error);
        }
      });
  }

  scheduler
    .command("run <name>")
    .description("立即执行一次任务")
    .action(async (name: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const manifest = await readManifest(cwd);
        ensurePlugin(manifest);
        const job = findJob(jobsOf(manifest), name);
        await runJob(command, globals, job);
        if (globals.json) printJson({ ok: true, data: { name, target: job.target } });
        else printSuccess(`已执行任务 ${name}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  scheduler
    .command("validate")
    .description("校验任务字段与目标格式")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const manifest = await readManifest(cwd);
        ensurePlugin(manifest);
        const jobs = jobsOf(manifest);
        const checks: Array<{ name: string; status: string; detail: string }> = [];
        for (const job of jobs) {
          try {
            parseTarget(job.target);
            checks.push({ name: job.name, status: "ok", detail: job.cron });
          } catch (error) {
            checks.push({
              name: job.name,
              status: "fail",
              detail: error instanceof Error ? error.message : String(error),
            });
          }
        }
        if (globals.json) printJson({ ok: checks.every((check) => check.status === "ok"), data: checks });
        else printTable(["任务", "状态", "详情"], checks.map((check) => [check.name, check.status, check.detail]));
        if (checks.some((check) => check.status === "fail")) process.exitCode = 1;
      } catch (error) {
        handleCliError(error);
      }
    });
}
