import { chmod, mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type CredentialSource = "qr" | "connector" | "manual" | "env" | "import";

export interface StoredBot {
  alias: string;
  appId: string;
  appSecret: string;
  source: CredentialSource;
  sandbox?: boolean;
  userOpenid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialStoreData {
  version: 1;
  defaultBot?: string;
  bots: Record<string, StoredBot>;
}

export interface ResolvedCredentials {
  appId: string;
  appSecret: string;
  alias?: string;
  sandbox?: boolean;
  source: CredentialSource | "explicit";
}

const EMPTY_STORE: CredentialStoreData = { version: 1, bots: {} };

export function getConfigDir(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "qqbot");
}

export function getStorePath(): string {
  return join(getConfigDir(), "bots.json");
}

function envFirst(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return undefined;
}

export async function readStore(): Promise<CredentialStoreData> {
  const path = getStorePath();
  try {
    const text = await readFile(path, "utf8");
    const parsed = JSON.parse(text) as Partial<CredentialStoreData>;
    if (!parsed || typeof parsed !== "object" || !parsed.bots) return { ...EMPTY_STORE };
    return {
      version: 1,
      defaultBot: parsed.defaultBot,
      bots: parsed.bots as Record<string, StoredBot>,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...EMPTY_STORE };
    throw new Error(`读取凭证库失败：${path}\n${String(error)}`);
  }
}

async function chmodBestEffort(path: string, mode: number): Promise<void> {
  try {
    await chmod(path, mode);
  } catch {
    // Windows / restricted filesystems: best effort only.
  }
}

export async function writeStore(data: CredentialStoreData): Promise<void> {
  const path = getStorePath();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await chmodBestEffort(dirname(path), 0o700);
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  await rename(tmp, path);
  await chmodBestEffort(path, 0o600);
}

export async function withStoreLock<T>(fn: () => Promise<T>, timeoutMs = 5000): Promise<T> {
  const lockPath = `${getStorePath()}.lock`;
  await mkdir(dirname(lockPath), { recursive: true, mode: 0o700 });
  const start = Date.now();
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  while (!handle) {
    try {
      handle = await open(lockPath, "wx", 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (Date.now() - start > timeoutMs) {
        throw new Error(`凭证库被占用：${lockPath}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  try {
    return await fn();
  } finally {
    await handle.close().catch(() => undefined);
    await rm(lockPath, { force: true }).catch(() => undefined);
  }
}

export async function listBots(): Promise<StoredBot[]> {
  const store = await readStore();
  return Object.values(store.bots).sort((a, b) => a.alias.localeCompare(b.alias));
}

export async function getBot(alias?: string): Promise<StoredBot | undefined> {
  const store = await readStore();
  const key = alias ?? store.defaultBot;
  if (key) return store.bots[key];
  const values = Object.values(store.bots);
  return values.length === 1 ? values[0] : undefined;
}

export async function getDefaultBotAlias(): Promise<string | undefined> {
  return (await readStore()).defaultBot;
}

export async function addBot(input: {
  alias?: string;
  appId: string;
  appSecret: string;
  source?: CredentialSource;
  sandbox?: boolean;
  userOpenid?: string;
  makeDefault?: boolean;
}): Promise<StoredBot> {
  const appId = input.appId.trim();
  const appSecret = input.appSecret.trim();
  if (!appId || !appSecret) throw new Error("AppID 和 AppSecret 不能为空");
  const alias = (input.alias?.trim() || appId).replace(/\s+/g, "-");

  return withStoreLock(async () => {
    const store = await readStore();
    if (store.bots[alias] && store.bots[alias]!.appId !== appId) {
      throw new Error(`别名 ${alias} 已被另一个机器人占用，请换一个别名或先删除`);
    }
    const now = new Date().toISOString();
    const existing = store.bots[alias];
    const bot: StoredBot = {
      alias,
      appId,
      appSecret,
      source: input.source ?? "manual",
      sandbox: input.sandbox ?? existing?.sandbox ?? false,
      userOpenid: input.userOpenid ?? existing?.userOpenid,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    store.bots[alias] = bot;
    if (input.makeDefault || !store.defaultBot) store.defaultBot = alias;
    await writeStore(store);
    return bot;
  });
}

export async function removeBot(alias: string): Promise<boolean> {
  return withStoreLock(async () => {
    const store = await readStore();
    if (!store.bots[alias]) return false;
    delete store.bots[alias];
    if (store.defaultBot === alias) {
      store.defaultBot = Object.keys(store.bots)[0];
    }
    await writeStore(store);
    return true;
  });
}

export async function setDefaultBot(alias: string): Promise<StoredBot> {
  return withStoreLock(async () => {
    const store = await readStore();
    const bot = store.bots[alias];
    if (!bot) throw new Error(`未找到机器人别名：${alias}`);
    store.defaultBot = alias;
    await writeStore(store);
    return bot;
  });
}

export async function resolveCredentials(options: {
  alias?: string;
  appId?: string;
  appSecret?: string;
  sandbox?: boolean;
} = {}): Promise<ResolvedCredentials> {
  if (options.appId && options.appSecret) {
    return {
      appId: options.appId,
      appSecret: options.appSecret,
      alias: options.alias,
      sandbox: options.sandbox,
      source: "explicit",
    };
  }

  const envAppId = envFirst("QQBOT_APP_ID", "QQ_APP_ID");
  const envAppSecret = envFirst("QQBOT_APP_SECRET", "QQ_APP_SECRET");
  if (envAppId && envAppSecret) {
    return {
      appId: envAppId,
      appSecret: envAppSecret,
      alias: options.alias ?? envFirst("QQBOT_BOT"),
      sandbox: options.sandbox ?? envFirst("QQBOT_SANDBOX") === "true",
      source: "env",
    };
  }

  const store = await readStore();
  const alias = options.alias ?? envFirst("QQBOT_BOT") ?? store.defaultBot;
  if (!alias) {
    throw new Error(
      "没有可用的机器人凭证。请运行 `qqbot bot bind` 扫码绑定，或 `qqbot bot add --app-id ... --app-secret-stdin`，或设置 QQBOT_APP_ID / QQBOT_APP_SECRET。",
    );
  }
  const bot = store.bots[alias];
  if (!bot) {
    throw new Error(`未找到机器人别名：${alias}。运行 \`qqbot bot list\` 查看已保存的机器人。`);
  }
  return {
    appId: bot.appId,
    appSecret: bot.appSecret,
    alias: bot.alias,
    sandbox: options.sandbox ?? bot.sandbox,
    source: bot.source,
  };
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "*".repeat(value.length);
  return `${value.slice(0, 4)}${"*".repeat(Math.max(4, value.length - 8))}${value.slice(-4)}`;
}

export function maskAppId(value: string): string {
  if (value.length <= 4) return value;
  return `${value.slice(0, 2)}***${value.slice(-2)}`;
}

export async function storeFileMode(): Promise<number | undefined> {
  try {
    return (await stat(getStorePath())).mode & 0o777;
  } catch {
    return undefined;
  }
}
