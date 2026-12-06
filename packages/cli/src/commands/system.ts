import type { Command } from "commander";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  createApp,
  getBot,
  getConfigDir,
  getDefaultBotAlias,
  getStorePath,
  listBots,
  loadConfig,
  maskAppId,
  resolveCredentials,
  storeFileMode,
} from "@qqbot-kit/core";
import {
  capture,
  createBotContext,
  globalOptions,
  projectPackageManager,
  resolveCwd,
  run,
  type GlobalOptions,
} from "../context.js";
import {
  CliError,
  handleCliError,
  printJson,
  printKeyValue,
  printLine,
  printSuccess,
  printTable,
  printWarn,
} from "../output.js";

interface GlobalConfig {
  defaultBot?: string;
  output?: "table" | "json";
  color?: boolean;
  sandbox?: boolean;
  logLevel?: string;
  registry?: string;
}

function configPath(): string {
  return join(getConfigDir(), "config.json");
}

async function readConfig(): Promise<GlobalConfig> {
  try {
    return JSON.parse(await readFile(configPath(), "utf8")) as GlobalConfig;
  } catch {
    return {};
  }
}

async function writeConfig(config: GlobalConfig): Promise<void> {
  await mkdir(getConfigDir(), { recursive: true, mode: 0o700 });
  await writeFile(configPath(), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  await chmod(configPath(), 0o600).catch(() => undefined);
}

function getPath(object: Record<string, unknown>, key: string): unknown {
  return key.split(".").reduce<unknown>((value, part) => {
    if (value && typeof value === "object") return (value as Record<string, unknown>)[part];
    return undefined;
  }, object);
}

function setPath(object: Record<string, unknown>, key: string, value: unknown): void {
  const parts = key.split(".");
  let current = object;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== "object") current[part] = {};
    current = current[part] as Record<string, unknown>;
  }
  current[parts[parts.length - 1]!] = value;
}

function deletePath(object: Record<string, unknown>, key: string): void {
  const parts = key.split(".");
  let current = object;
  for (const part of parts.slice(0, -1)) {
    const next = current[part];
    if (!next || typeof next !== "object") return;
    current = next as Record<string, unknown>;
  }
  delete current[parts[parts.length - 1]!];
}

function parseValue(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

async function openUrl(url: string, cwd: string): Promise<void> {
  const result = await capture(process.platform === "darwin" ? "open" : "xdg-open", [url], cwd);
  if (result.code !== 0) printLine(url);
}

async function doctor(globals: GlobalOptions): Promise<void> {
  const checks: Array<{ name: string; status: "ok" | "warn" | "fail"; detail: string }> = [];
  const major = Number(process.versions.node.split(".")[0]);
  checks.push({
    name: "Node.js",
    status: major >= 22 ? "ok" : "fail",
    detail: `${process.version}（需要 >= 22.12）`,
  });

  const storePath = getStorePath();
  checks.push({
    name: "凭证库",
    status: existsSync(storePath) ? "ok" : "warn",
    detail: existsSync(storePath) ? storePath : "尚未创建，运行 qqbot bot bind",
  });
  const mode = await storeFileMode();
  if (mode !== undefined) {
    checks.push({
      name: "凭证库权限",
      status: (mode & 0o077) === 0 ? "ok" : "warn",
      detail: `0${mode.toString(8)}${(mode & 0o077) === 0 ? "" : "（建议 0600）"}`,
    });
  }

  const bots = await listBots();
  const defaultAlias = await getDefaultBotAlias();
  checks.push({
    name: "机器人",
    status: bots.length ? "ok" : "warn",
    detail: bots.length ? `${bots.length} 个，默认 ${defaultAlias ?? "-"}` : "没有保存的机器人",
  });

  if (bots.length) {
    try {
      const credentials = await resolveCredentials({ alias: defaultAlias });
      const context = await createBotContext(
        { optsWithGlobals: () => globals } as unknown as Command,
        globals,
      );
      await context.bot.api.getToken();
      checks.push({ name: "Token", status: "ok", detail: maskAppId(credentials.appId) });
    } catch (error) {
      checks.push({
        name: "Token",
        status: "fail",
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  for (const [name, command] of [
    ["pnpm", ["--version"]],
    ["git", ["--version"]],
    ["ffmpeg", ["-version"]],
  ] as const) {
    const result = await capture(name, [...command], process.cwd());
    checks.push({
      name,
      status: result.code === 0 ? "ok" : name === "ffmpeg" ? "warn" : "fail",
      detail: result.code === 0 ? (result.stdout.split("\n")[0] ?? "") : "未安装",
    });
  }

  if (globals.json) {
    printJson({ ok: checks.every((check) => check.status !== "fail"), data: checks });
    return;
  }
  printTable(
    ["检查项", "状态", "详情"],
    checks.map((check) => [check.name, check.status === "ok" ? "通过" : check.status === "warn" ? "警告" : "失败", check.detail]),
  );
  if (checks.some((check) => check.status === "fail")) process.exitCode = 1;
}

export function registerSystemCommands(program: Command): void {
  const config = program.command("config").description("全局配置");

  config
    .command("list")
    .description("列出全局配置")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const data = await readConfig();
        if (globals.json) printJson({ ok: true, data });
        else printKeyValue(Object.entries(data).length ? Object.entries(data) : [["配置", "空"]]);
      } catch (error) {
        handleCliError(error);
      }
    });

  config
    .command("get <key>")
    .description("读取配置项")
    .action(async (key: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const data = await readConfig();
        const value = getPath(data as Record<string, unknown>, key);
        if (globals.json) printJson({ ok: true, data: { key, value } });
        else printLine(value === undefined ? "" : (JSON.stringify(value) ?? String(value)));
      } catch (error) {
        handleCliError(error);
      }
    });

  config
    .command("set <key> <value>")
    .description("设置配置项")
    .action(async (key: string, value: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const data = (await readConfig()) as Record<string, unknown>;
        setPath(data, key, parseValue(value));
        await writeConfig(data as GlobalConfig);
        if (globals.json) printJson({ ok: true, data: { key, value: getPath(data, key) } });
        else printSuccess(`已设置 ${key}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  config
    .command("unset <key>")
    .description("删除配置项")
    .action(async (key: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const data = (await readConfig()) as Record<string, unknown>;
        deletePath(data, key);
        await writeConfig(data as GlobalConfig);
        if (globals.json) printJson({ ok: true, data: { key } });
        else printSuccess(`已删除 ${key}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  config
    .command("path")
    .description("显示配置文件路径")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      if (globals.json) printJson({ ok: true, data: { path: configPath(), store: getStorePath() } });
      else printLine(configPath());
    });

  config
    .command("edit")
    .description("用 $EDITOR / $VISUAL 编辑全局配置")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const editor = process.env.EDITOR || process.env.VISUAL;
        if (!editor) throw new CliError("请设置 $EDITOR 或 $VISUAL", "USAGE");
        await mkdir(getConfigDir(), { recursive: true, mode: 0o700 });
        if (!existsSync(configPath())) await writeConfig({});
        const code = await run(editor, [configPath()], process.cwd());
        if (code !== 0) throw new CliError(`编辑器退出码 ${code}`, "GENERAL");
        if (globals.json) printJson({ ok: true, data: { path: configPath() } });
        else printSuccess(`已编辑 ${configPath()}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  program
    .command("doctor")
    .description("检查环境、凭证与依赖")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        await doctor(globals);
      } catch (error) {
        handleCliError(error);
      }
    });

  const open = program.command("open").description("打开官方页面");

  open
    .command("console")
    .description("打开 QQ 开放平台")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      await openUrl("https://q.qq.com/#/apps", resolveCwd(globals));
    });

  open
    .command("docs")
    .description("打开 QQ 机器人 API 文档")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      await openUrl("https://bot.q.qq.com/wiki/develop/api-v2/", resolveCwd(globals));
    });

  open
    .command("agent")
    .description("打开 Agent 接入指南")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      await openUrl("https://bot.qq.com/agent-qqbot", resolveCwd(globals));
    });

  program
    .command("completion <shell>")
    .description("输出 shell 补全脚本")
    .action(async (shell: string, _options, command: Command) => {
      const globals = globalOptions(command);
      const commands = "bot project plugin msg media menu panel group guild user api listen create init dev start build test lint config doctor open templates update inspect";
      if (shell === "bash") {
        process.stdout.write(
          `_qqbot_complete() {\n  local cur="\${COMP_WORDS[COMP_CWORD]}"\n  COMPREPLY=( $(compgen -W "${commands}" -- "$cur") )\n}\ncomplete -F _qqbot_complete qqbot\n`,
        );
      } else if (shell === "zsh") {
        process.stdout.write(`#compdef qqbot\n_arguments '1:command:(${commands})'\n`);
      } else if (shell === "fish") {
        process.stdout.write(`complete -c qqbot -f -a "${commands}"\n`);
      } else {
        handleCliError(new CliError("shell 仅支持 bash、zsh、fish", "USAGE"));
      }
    });

  program
    .command("update")
    .description("检查新版本")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const result = await capture("npm", ["view", "@qqbot-kit/cli", "version"], process.cwd());
        const latest = result.stdout.trim();
        const current = "0.1.0";
        if (globals.json) printJson({ ok: true, data: { current, latest } });
        else if (!latest || latest === current) printSuccess(`已是最新版本 ${current}`);
        else printLine(`当前 ${current}，最新 ${latest}。升级：pnpm add -g @qqbot-kit/cli@latest`);
      } catch (error) {
        handleCliError(error);
      }
    });

  program
    .command("inspect")
    .description("加载项目并打印机器人、插件、命令与中间件")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const cwd = resolveCwd(globals);
        const loaded = await loadConfig({ cwd, path: globals.config });
        let app;
        try {
          app = await createApp({ config: loaded.config, cwd: loaded.root });
        } catch (error) {
          const configPath = loaded.path ?? cwd;
          const raw = existsSync(configPath) ? await readFile(configPath, "utf8") : "";
          if (globals.json) {
            printJson({
              ok: true,
              data: { path: configPath, raw, warning: error instanceof Error ? error.message : String(error) },
            });
          } else {
            printKeyValue([
              ["配置", configPath],
              ["项目包管理器", projectPackageManager(cwd)],
              ["加载失败", error instanceof Error ? error.message : String(error)],
            ]);
            printLine("");
            printLine(raw);
          }
          return;
        }

        const data = {
          config: loaded.path,
          bots: app.bots.map((runtime) => ({
            alias: runtime.config.alias,
            transport: runtime.config.transport ?? "websocket",
            sandbox: runtime.config.sandbox,
          })),
          plugins: app.loadedPlugins,
          commands: app.commands.list().map((item) => ({
            name: Array.isArray(item.name) ? item.name[0] : item.name,
            description: item.description,
          })),
          middlewareCount: app.middleware.list().length,
        };
        await app.stop();
        if (globals.json) {
          printJson({ ok: true, data });
          return;
        }
        printKeyValue([
          ["配置", data.config],
          ["机器人", data.bots.length],
          ["插件", data.plugins.length],
          ["命令", data.commands.length],
          ["额外中间件", data.middlewareCount],
        ]);
        printTable(
          ["插件", "作用域", "版本", "启用"],
          data.plugins.map((plugin) => [plugin.name, plugin.scope, plugin.version ?? "-", plugin.enabled ? "是" : "否"]),
        );
        printTable(
          ["命令", "说明"],
          data.commands.map((item) => [String(item.name), item.description ?? ""]),
        );
      } catch (error) {
        handleCliError(error);
      }
    });
}
