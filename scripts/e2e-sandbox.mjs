import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const envPath = process.env.QQBOT_E2E_ENV ?? join(homedir(), ".openqq", ".env");
if (!existsSync(envPath)) {
  console.error(`未找到凭证文件：${envPath}`);
  process.exit(1);
}

const env = {};
for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
  if (!line || line.trim().startsWith("#")) continue;
  const index = line.indexOf("=");
  if (index < 0) continue;
  const key = line.slice(0, index).trim();
  let value = line.slice(index + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  env[key] = value;
}

let bots = [];
try {
  bots = JSON.parse(env.QQ_BOTS ?? "[]");
} catch {
  bots = [];
}
const first = Array.isArray(bots) ? bots[0] : undefined;
const appId = env.QQ_APP_ID ?? first?.appId;
const appSecret = env.QQ_APP_SECRET ?? first?.secret;
const sandbox = String(env.QQ_SANDBOX ?? first?.sandbox ?? false) === "true";

if (!appId || !appSecret) {
  console.error("凭证文件缺少 QQ_APP_ID / QQ_APP_SECRET");
  process.exit(1);
}

const cli = process.env.QQBOT_CLI ?? "packages/cli/dist/index.js";
const childEnv = {
  ...process.env,
  QQBOT_APP_ID: appId,
  QQBOT_APP_SECRET: appSecret,
  QQBOT_BOT_ALIAS: "e2e",
  QQBOT_SANDBOX: sandbox ? "true" : "false",
};

function run(name, args) {
  const result = spawnSync(process.execPath, [cli, ...args, "--json"], {
    encoding: "utf8",
    env: childEnv,
    timeout: 45_000,
  });
  const ok = result.status === 0;
  let data;
  try {
    data = JSON.parse(result.stdout);
  } catch {
    data = undefined;
  }
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) {
    console.error((result.stderr || result.stdout || "").trim().slice(0, 500));
  }
  return { ok, data };
}

const results = [];
results.push(run("bot verify", ["bot", "verify", ...(sandbox ? ["--sandbox"] : [])]));
results.push(run("bot me", ["bot", "me", ...(sandbox ? ["--sandbox"] : [])]));
results.push(run("menu get", ["menu", "get", ...(sandbox ? ["--sandbox"] : [])]));
results.push(run("api /users/@me", ["api", "GET", "/users/@me", ...(sandbox ? ["--sandbox"] : [])]));

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${sandbox ? " (sandbox)" : " (production)"}`);
process.exit(failed.length ? 1 : 0);
