import type { Command } from "commander";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  addBot,
  getBot,
  getDefaultBotAlias,
  listBots,
  maskAppId,
  maskSecret,
  removeBot,
  resolveCredentials,
  setDefaultBot,
  type StoredBot,
} from "@qqbot-kit/core";
import {
  confirm,
  createBotContext,
  globalOptions,
  prompt,
  readStdin,
  resolveCwd,
  type GlobalOptions,
} from "../context.js";
import { bindBot } from "../qr.js";
import { decryptJson, encryptJson, type EncryptedEnvelope } from "../secure.js";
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

function publicBot(bot: StoredBot, showSecret = false): Record<string, unknown> {
  return {
    alias: bot.alias,
    appId: maskAppId(bot.appId),
    appSecret: showSecret ? bot.appSecret : maskSecret(bot.appSecret),
    source: bot.source,
    sandbox: bot.sandbox ?? false,
    userOpenid: bot.userOpenid,
    createdAt: bot.createdAt,
    updatedAt: bot.updatedAt,
  };
}

async function verifyBot(bot: Awaited<ReturnType<typeof createBotContext>>["bot"]): Promise<Record<string, unknown>> {
  const [me, gateway, token] = await Promise.all([
    bot.api.get<Record<string, unknown>>("/users/@me"),
    bot.api.get<Record<string, unknown>>("/gateway"),
    bot.api.getToken(),
  ]);
  const status = bot.tokenManager.getStatus(bot.appId);
  return {
    bot: me,
    gateway,
    token: {
      status: status.status,
      expiresAt: status.expiresAt,
      length: token.length,
    },
    connectionState: bot.connectionState,
  };
}

async function checkWebSocket(
  context: Awaited<ReturnType<typeof createBotContext>>,
  timeoutMs = 20_000,
): Promise<Record<string, unknown>> {
  const { bot, logger } = context;
  let readyData: unknown;
  const ready = new Promise<unknown>((resolve, reject) => {
    let timer: NodeJS.Timeout;
    function cleanup(): void {
      clearTimeout(timer);
      bot.off("ready", onReady);
      bot.off("error", onError);
    }
    function onReady(data: unknown): void {
      readyData = data;
      cleanup();
      resolve(data);
    }
    function onError(error: Error): void {
      cleanup();
      reject(error);
    }
    timer = setTimeout(() => {
      cleanup();
      reject(new Error(`WebSocket 连接超时（${timeoutMs}ms）`));
    }, timeoutMs);
    bot.on("ready", onReady);
    bot.on("error", onError);
  });
  const started = bot.start();
  try {
    await ready;
    const result = {
      state: bot.connectionState,
      ping: bot.ping,
      lastHeartbeatAt: bot.lastHeartbeatAt,
      ready: readyData,
    };
    bot.stop();
    await started.catch(() => undefined);
    return result;
  } catch (error) {
    bot.stop();
    await started.catch(() => undefined);
    logger.error("WebSocket 检查失败", { error: String(error) });
    throw error;
  }
}

async function maybeVerify(
  context: Awaited<ReturnType<typeof createBotContext>>,
  enabled: boolean,
): Promise<Record<string, unknown> | undefined> {
  if (!enabled) return undefined;
  try {
    return await verifyBot(context.bot);
  } catch (error) {
    printLine(`凭证已保存，但在线校验失败：${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

export function registerBotCommands(program: Command): void {
  const bot = program.command("bot").description("管理机器人凭证与官方机器人信息");

  bot
    .command("add")
    .description("手动添加机器人 AppID / AppSecret")
    .option("--app-id <id>", "机器人 AppID")
    .option("--app-secret <secret>", "机器人 AppSecret（会出现在进程参数中，不推荐）")
    .option("--app-secret-stdin", "从 stdin 读取 AppSecret")
    .option("--alias <alias>", "本地别名")
    .option("--sandbox", "标记为沙箱机器人")
    .option("--no-verify", "添加后不进行在线校验")
    .option("--make-default", "设为默认机器人")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        let appId = options.appId as string | undefined;
        let appSecret = options.appSecret as string | undefined;
        if (options.appSecretStdin) appSecret = await readStdin();
        if (!appId) appId = await prompt("AppID");
        if (!appSecret) appSecret = await prompt("AppSecret");
        if (!appId || !appSecret) throw new CliError("AppID 和 AppSecret 不能为空", "USAGE");

        const stored = await addBot({
          alias: options.alias as string | undefined,
          appId,
          appSecret,
          source: "manual",
          sandbox: Boolean(options.sandbox ?? globals.sandbox),
          makeDefault: Boolean(options.makeDefault),
        });
        printSuccess(`已保存机器人 ${stored.alias}`);
        if (globals.json) {
          printJson({ ok: true, data: publicBot(stored) });
          return;
        }
        printKeyValue(Object.entries(publicBot(stored)));

        if (options.verify !== false) {
          const context = await createBotContext(command, { ...globals, bot: stored.alias });
          const result = await maybeVerify(context, true);
          if (result) printSuccess("在线校验通过");
        }
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("bind")
    .description("扫码绑定机器人并保存凭证")
    .option("--provider <provider>", "auto | builtin | connector", "auto")
    .option("--alias <alias>", "本地别名")
    .option("--source <source>", "扫码页接入方标识", "qqbot-kit")
    .option("--timeout <ms>", "超时时间（毫秒）", (value) => Number(value))
    .option("--no-qr", "只打印链接，不渲染二维码")
    .option("--sandbox", "标记为沙箱机器人")
    .option("--no-verify", "绑定后不进行在线校验")
    .option("--make-default", "设为默认机器人")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const provider = String(options.provider ?? "auto") as "auto" | "builtin" | "connector";
        if (!["auto", "builtin", "connector"].includes(provider)) {
          throw new CliError("--provider 仅支持 auto、builtin、connector", "USAGE");
        }
        const stored = await bindBot(provider, {
          alias: options.alias as string | undefined,
          source: options.source as string | undefined,
          timeoutMs: options.timeout as number | undefined,
          noQr: options.qr === false,
          sandbox: Boolean(options.sandbox ?? globals.sandbox),
          makeDefault: Boolean(options.makeDefault),
        });
        if (globals.json) {
          printJson({ ok: true, data: publicBot(stored) });
          return;
        }
        printKeyValue(Object.entries(publicBot(stored)));
        if (options.verify !== false) {
          const context = await createBotContext(command, { ...globals, bot: stored.alias });
          const result = await maybeVerify(context, true);
          if (result) printSuccess("在线校验通过");
        }
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("list")
    .description("列出本地已保存的机器人")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const [bots, defaultAlias] = await Promise.all([listBots(), getDefaultBotAlias()]);
        if (globals.json) {
          printJson({ ok: true, data: { defaultBot: defaultAlias, bots: bots.map((item) => publicBot(item)) } });
          return;
        }
        if (bots.length === 0) {
          printLine("还没有保存的机器人。运行 `qqbot bot bind` 或 `qqbot bot add`。");
          return;
        }
        printTable(
          ["别名", "AppID", "来源", "沙箱", "默认", "更新时间"],
          bots.map((item) => [
            item.alias,
            maskAppId(item.appId),
            item.source,
            item.sandbox ? "是" : "否",
            item.alias === defaultAlias ? "是" : "",
            item.updatedAt,
          ]),
        );
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("use <alias>")
    .description("设置默认机器人")
    .action(async (alias: string, _options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const stored = await setDefaultBot(alias);
        if (globals.json) printJson({ ok: true, data: publicBot(stored) });
        else printSuccess(`默认机器人已切换为 ${alias}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("show [alias]")
    .description("查看机器人详情")
    .option("--show-secret", "显示完整 AppSecret")
    .action(async (alias: string | undefined, options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const stored = await getBot(alias);
        if (!stored) throw new CliError(alias ? `未找到机器人：${alias}` : "没有默认机器人", "NOT_FOUND");
        const data = publicBot(stored, Boolean(options.showSecret));
        if (globals.json) {
          printJson({ ok: true, data });
          return;
        }
        printKeyValue(Object.entries(data));
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("remove <alias>")
    .description("删除本地机器人凭证")
    .option("--yes", "跳过确认")
    .action(async (alias: string, options, command: Command) => {
      const globals = globalOptions(command);
      try {
        if (!options.yes && !globals.json) {
          const ok = await confirm(`确认删除机器人 ${alias} 的本地凭证？`, globals);
          if (!ok) throw new CliError("已取消", "GENERAL");
        }
        const removed = await removeBot(alias);
        if (!removed) throw new CliError(`未找到机器人：${alias}`, "NOT_FOUND");
        if (globals.json) printJson({ ok: true, data: { alias, removed: true } });
        else printSuccess(`已删除 ${alias}`);
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("verify")
    .description("校验凭证、token、机器人信息与网关")
    .option("--ws", "额外建立一次 WebSocket 连接")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const result = await verifyBot(context.bot);
        if (options.ws) result.websocket = await checkWebSocket(context);
        if (globals.json) {
          printJson({ ok: true, data: result });
          return;
        }
        printSuccess("凭证校验通过");
        printKeyValue([
          ["AppID", maskAppId(context.credentials.appId)],
          ["别名", context.credentials.alias],
          ["沙箱", context.credentials.sandbox ? "是" : "否"],
          ["机器人", (result.bot as { username?: string }).username],
          ["Token 状态", (result.token as { status?: string }).status],
          ["网关", (result.gateway as { url?: string }).url],
          ["WebSocket", result.websocket ? "已连接" : "未检查"],
        ]);
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("status")
    .description("建立 WebSocket 并查看连接状态与延迟")
    .option("--timeout <ms>", "连接超时", (value) => Number(value), 20000)
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const result = await checkWebSocket(context, options.timeout as number);
        if (globals.json) {
          printJson({ ok: true, data: result });
          return;
        }
        printSuccess("WebSocket 已连接");
        printKeyValue([
          ["状态", result.state],
          ["延迟", `${result.ping} ms`],
          ["最后心跳", result.lastHeartbeatAt],
        ]);
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("me")
    .description("获取机器人详情")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const me = await context.bot.api.get<Record<string, unknown>>("/users/@me");
        if (globals.json) printJson({ ok: true, data: me });
        else printKeyValue(Object.entries(me));
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("guilds")
    .description("获取机器人所在频道列表")
    .action(async (_options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const guilds = await context.bot.api.get<unknown[]>("/users/@me/guilds");
        if (globals.json) {
          printJson({ ok: true, data: guilds });
          return;
        }
        printTable(
          ["频道 ID", "名称"],
          guilds.map((item) => {
            const guild = item as Record<string, unknown>;
            return [String(guild.id ?? ""), String(guild.name ?? "")];
          }),
        );
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("share")
    .description("生成机器人分享链接")
    .option("--callback-data <data>", "回传数据，最长 32 字符")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const response = await context.bot.api.post<{ data?: { url?: string } }>("/v2/generate_url_link", {
          callback_data: options.callbackData,
        });
        if (globals.json) printJson({ ok: true, data: response });
        else printLine(response.data?.url ?? JSON.stringify(response));
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("token")
    .description("查看 access_token 状态")
    .option("--show-token", "显示完整 token")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const context = await createBotContext(command, globals);
        const token = await context.bot.api.getToken();
        const status = context.bot.tokenManager.getStatus(context.bot.appId);
        const data = {
          status: status.status,
          expiresAt: status.expiresAt,
          token: options.showToken ? token : maskSecret(token),
        };
        if (globals.json) printJson({ ok: true, data });
        else printKeyValue(Object.entries(data));
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("export [alias]")
    .description("导出机器人凭证")
    .requiredOption("--file <path>", "输出文件")
    .option("--all", "导出全部机器人")
    .option("--with-secrets", "导出完整 AppSecret（AES-256-GCM 加密）")
    .option("--passphrase <pass>", "导出密码")
    .option("--yes", "跳过确认")
    .action(async (alias: string | undefined, options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const bots = await listBots();
        let selected: StoredBot[];
        if (options.all) {
          selected = bots;
        } else if (alias) {
          const found = await getBot(alias);
          if (!found) throw new CliError(`未找到机器人：${alias}`, "NOT_FOUND");
          selected = [found];
        } else {
          const defaultAlias = await getDefaultBotAlias();
          const found = defaultAlias ? await getBot(defaultAlias) : bots.length === 1 ? bots[0] : undefined;
          if (!found) throw new CliError("没有默认机器人，请指定别名或 --all", "NOT_FOUND");
          selected = [found];
        }
        if (selected.length === 0) throw new CliError("没有可导出的机器人", "NOT_FOUND");

        const file = resolve(resolveCwd(globals), options.file);
        await mkdir(dirname(file), { recursive: true });

        if (options.withSecrets) {
          let passphrase = options.passphrase as string | undefined;
          if (!passphrase) passphrase = await prompt("导出密码", { silent: true });
          if (!passphrase) throw new CliError("需要 --passphrase 或交互输入密码", "USAGE");
          if (!options.yes && process.stdin.isTTY) {
            const ok = await confirm(`将导出 ${selected.length} 个机器人的完整密钥到 ${file}，继续？`, globals);
            if (!ok) throw new CliError("已取消", "GENERAL");
          }
          const envelope = encryptJson(
            { exportedAt: new Date().toISOString(), bots: selected },
            passphrase,
          );
          await writeFile(file, `${JSON.stringify(envelope, null, 2)}\n`, { mode: 0o600 });
          await chmod(file, 0o600).catch(() => undefined);
          if (globals.json) {
            printJson({ ok: true, data: { file, count: selected.length, withSecrets: true } });
          } else {
            printSuccess(`已加密导出 ${selected.length} 个机器人：${file}`);
            printWarn("导出文件包含完整密钥，请妥善保管。");
          }
          return;
        }

        const metadata = selected.map(({ appSecret: _secret, ...rest }) => rest);
        const data = {
          format: "qqbot-bot-metadata",
          version: 1,
          exportedAt: new Date().toISOString(),
          bots: metadata,
        };
        await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
        if (globals.json) {
          printJson({ ok: true, data: { file, count: selected.length, withSecrets: false } });
        } else {
          printSuccess(`已导出 ${selected.length} 个机器人的元数据（不含密钥）：${file}`);
        }
      } catch (error) {
        handleCliError(error);
      }
    });

  bot
    .command("import")
    .description("从加密文件导入机器人凭证")
    .requiredOption("--file <path>", "输入文件")
    .option("--passphrase <pass>", "解密密码")
    .option("--yes", "跳过确认")
    .option("--make-default", "把第一个导入的机器人设为默认")
    .action(async (options, command: Command) => {
      const globals = globalOptions(command);
      try {
        const file = resolve(resolveCwd(globals), options.file);
        const raw = JSON.parse(await readFile(file, "utf8")) as EncryptedEnvelope;
        if (!raw.encrypted) {
          throw new CliError("该文件不含密钥，无法导入。请使用 bot export --with-secrets 导出。", "USAGE");
        }
        let passphrase = options.passphrase as string | undefined;
        if (!passphrase) passphrase = await prompt("导入密码", { silent: true });
        if (!passphrase) throw new CliError("需要 --passphrase 或交互输入密码", "USAGE");
        const payload = decryptJson(raw, passphrase) as { bots?: StoredBot[] };
        if (!Array.isArray(payload.bots) || payload.bots.length === 0) {
          throw new CliError("导出文件没有机器人数据", "USAGE");
        }
        if (!options.yes) {
          if (!process.stdin.isTTY) throw new CliError("非交互导入请加 --yes", "USAGE");
          const ok = await confirm(
            `将导入 ${payload.bots.length} 个机器人：${payload.bots.map((item) => item.alias).join(", ")}，继续？`,
            globals,
          );
          if (!ok) throw new CliError("已取消", "GENERAL");
        }

        const imported: StoredBot[] = [];
        for (const [index, item] of payload.bots.entries()) {
          if (!item.appId || !item.appSecret) continue;
          const stored = await addBot({
            alias: item.alias,
            appId: item.appId,
            appSecret: item.appSecret,
            source: "import",
            sandbox: item.sandbox,
            userOpenid: item.userOpenid,
            makeDefault: Boolean(options.makeDefault && index === 0),
          });
          imported.push(stored);
        }
        if (globals.json) printJson({ ok: true, data: { imported: imported.map((item) => publicBot(item)) } });
        else {
          printSuccess(`已导入 ${imported.length} 个机器人`);
          printTable(
            ["别名", "AppID"],
            imported.map((item) => [item.alias, maskAppId(item.appId)]),
          );
        }
      } catch (error) {
        handleCliError(error);
      }
    });
}
