import { createDecipheriv, randomBytes } from "node:crypto";
import { request } from "node:https";
import qrcodeTerminal from "qrcode-terminal";
import { addBot, maskAppId, type StoredBot } from "@qqbot-kit/core";
import { CliError, printLine, printSuccess, printWarn } from "./output.js";

const PORTAL_HOST = "q.qq.com";
const CREATE_PATH = "/lite/create_bind_task";
const POLL_PATH = "/lite/poll_bind_result";
const CONNECT_PATH = "/qqbot/openclaw/connect.html";
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_INTERVAL_MS = 2000;

export interface QrBindOptions {
  source?: string;
  timeoutMs?: number;
  alias?: string;
  sandbox?: boolean;
  makeDefault?: boolean;
  noQr?: boolean;
  signal?: AbortSignal;
}

export interface QrBindResult {
  appId: string;
  appSecret: string;
  userOpenid?: string;
}

interface PortalResponse<T> {
  retcode: number;
  msg?: string;
  data?: T;
}

function postJson<T>(url: string, body: unknown, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(
      url,
      {
        method: "POST",
        timeout: timeoutMs,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          "User-Agent": "Mozilla/5.0 (QQBot/1.0)",
        },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          text += chunk;
        });
        res.on("end", () => {
          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`HTTP ${res.statusCode} from ${url}: ${text.slice(0, 200)}`));
            return;
          }
          try {
            resolve(JSON.parse(text) as T);
          } catch (error) {
            reject(new Error(`解析 ${url} 响应失败：${String(error)}`));
          }
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error(`请求超时：${url}`));
    });
    req.on("error", reject);
    req.end(payload);
  });
}

async function createBindTask(): Promise<{ taskId: string; key: string }> {
  const key = randomBytes(32).toString("base64");
  const response = await postJson<PortalResponse<{ task_id?: string }>>(`https://${PORTAL_HOST}${CREATE_PATH}`, { key });
  if (response.retcode !== 0) throw new Error(response.msg ?? "create_bind_task 失败");
  const taskId = response.data?.task_id;
  if (!taskId) throw new Error("create_bind_task 未返回 task_id");
  return { taskId, key };
}

async function pollBindResult(taskId: string): Promise<{
  status: number;
  appId?: string;
  encryptedSecret?: string;
  userOpenid?: string;
}> {
  const response = await postJson<
    PortalResponse<{
      status?: number;
      bot_appid?: string;
      bot_encrypt_secret?: string;
      user_openid?: string;
    }>
  >(`https://${PORTAL_HOST}${POLL_PATH}`, { task_id: taskId });
  if (response.retcode !== 0) throw new Error(response.msg ?? "poll_bind_result 失败");
  const data = response.data ?? {};
  return {
    status: Number(data.status ?? 0),
    appId: data.bot_appid ? String(data.bot_appid) : undefined,
    encryptedSecret: data.bot_encrypt_secret ? String(data.bot_encrypt_secret) : undefined,
    userOpenid: data.user_openid ? String(data.user_openid) : undefined,
  };
}

export function decryptSecret(encryptedBase64: string, keyBase64: string): string {
  const key = Buffer.from(keyBase64, "base64");
  const raw = Buffer.from(encryptedBase64, "base64");
  if (key.length !== 32) throw new Error("绑定密钥长度无效");
  if (raw.length <= 28) throw new Error("绑定密文长度无效");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const ciphertext = raw.subarray(12, raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function buildConnectUrl(taskId: string, source = "qqbot-kit"): string {
  return `https://${PORTAL_HOST}${CONNECT_PATH}?task_id=${encodeURIComponent(taskId)}&source=${encodeURIComponent(source)}&_wv=2`;
}

function renderQr(url: string, noQr?: boolean): void {
  printLine(`扫码链接：${url}`);
  if (noQr || !process.stdout.isTTY) return;
  qrcodeTerminal.generate(url, { small: true }, (qr) => {
    process.stdout.write(`${qr}\n`);
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("已取消", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("已取消", "AbortError"));
      },
      { once: true },
    );
  });
}

export async function builtinQrBind(options: QrBindOptions = {}): Promise<QrBindResult> {
  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let refreshes = 0;

  while (Date.now() < deadline) {
    const { taskId, key } = await createBindTask();
    const url = buildConnectUrl(taskId, options.source ?? "qqbot-kit");
    renderQr(url, options.noQr);

    while (Date.now() < deadline) {
      let result: Awaited<ReturnType<typeof pollBindResult>>;
      try {
        result = await pollBindResult(taskId);
      } catch (error) {
        printWarn(`轮询绑定结果失败，稍后重试：${error instanceof Error ? error.message : String(error)}`);
        await sleep(POLL_INTERVAL_MS, options.signal);
        continue;
      }

      if (result.status === 2) {
        if (!result.appId || !result.encryptedSecret) throw new Error("扫码成功但未返回完整凭证");
        const appSecret = decryptSecret(result.encryptedSecret, key);
        printSuccess(`扫码绑定成功：${maskAppId(result.appId)}`);
        return { appId: result.appId, appSecret, userOpenid: result.userOpenid };
      }

      if (result.status === 3) {
        refreshes += 1;
        if (refreshes > 5) throw new Error("二维码多次过期，请稍后重试");
        printWarn("二维码已过期，正在刷新…");
        break;
      }

      await sleep(POLL_INTERVAL_MS, options.signal);
    }
  }

  throw new Error("扫码绑定超时");
}

export async function connectorQrBind(options: QrBindOptions = {}): Promise<QrBindResult> {
  let connector: typeof import("@tencent-connect/qqbot-connector");
  try {
    connector = await import("@tencent-connect/qqbot-connector");
  } catch {
    throw new CliError(
      "未安装 @tencent-connect/qqbot-connector。可运行 `pnpm add @tencent-connect/qqbot-connector` 后重试，或使用 --provider builtin。",
      "USAGE",
    );
  }

  return new Promise<QrBindResult>((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error("扫码绑定超时"));
    }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    const stop = connector.startQrConnect(
      {
        onSuccess(credentials) {
          clearTimeout(timer);
          const first = credentials[0];
          if (!first) {
            reject(new Error("扫码成功但未返回凭证"));
            return;
          }
          printSuccess(`扫码绑定成功：${maskAppId(first.appId)}`);
          resolve({
            appId: first.appId,
            appSecret: first.appSecret,
            userOpenid: first.userOpenid,
          });
        },
        onFailure(error) {
          clearTimeout(timer);
          reject(error);
        },
        onQrDisplayed(url) {
          renderQr(url, options.noQr);
        },
        onQrExpired() {
          printWarn("二维码已过期，正在刷新…");
        },
      },
      {
        displayQrCodeToConsole: false,
        source: options.source ?? "qqbot-kit",
        signal: options.signal,
      },
    );
  });
}

export async function bindBot(
  provider: "auto" | "builtin" | "connector",
  options: QrBindOptions = {},
): Promise<StoredBot> {
  let result: QrBindResult;
  if (provider === "connector") {
    result = await connectorQrBind(options);
  } else if (provider === "builtin") {
    result = await builtinQrBind(options);
  } else {
    try {
      result = await builtinQrBind(options);
    } catch (error) {
      printWarn(`内置扫码失败：${error instanceof Error ? error.message : String(error)}`);
      printWarn("尝试 connector 适配器…");
      result = await connectorQrBind(options);
    }
  }

  return addBot({
    alias: options.alias,
    appId: result.appId,
    appSecret: result.appSecret,
    source: provider === "connector" ? "connector" : "qr",
    sandbox: options.sandbox,
    userOpenid: result.userOpenid,
    makeDefault: options.makeDefault,
  });
}
