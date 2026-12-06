import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addBot,
  getBot,
  getDefaultBotAlias,
  getStorePath,
  listBots,
  removeBot,
  resolveCredentials,
  setDefaultBot,
} from "../src/credentials.js";

let home: string;
const originalXdg = process.env.XDG_CONFIG_HOME;
const originalEnv = { ...process.env };

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "qqbot-kit-credentials-"));
  process.env.XDG_CONFIG_HOME = home;
  delete process.env.QQBOT_APP_ID;
  delete process.env.QQBOT_APP_SECRET;
  delete process.env.QQ_APP_ID;
  delete process.env.QQ_APP_SECRET;
  delete process.env.QQBOT_BOT;
});

afterEach(async () => {
  process.env = { ...originalEnv };
  process.env.XDG_CONFIG_HOME = originalXdg;
  await rm(home, { recursive: true, force: true });
});

describe("credentials store", () => {
  it("adds, lists, resolves and removes a bot", async () => {
    const bot = await addBot({
      alias: "demo",
      appId: "1234567890",
      appSecret: "secret-value",
      source: "manual",
      makeDefault: true,
    });
    expect(bot.alias).toBe("demo");
    expect(await getDefaultBotAlias()).toBe("demo");
    expect((await listBots()).map((item) => item.alias)).toEqual(["demo"]);

    const resolved = await resolveCredentials({ alias: "demo" });
    expect(resolved.appId).toBe("1234567890");
    expect(resolved.appSecret).toBe("secret-value");

    const mode = (await stat(getStorePath())).mode & 0o777;
    expect(mode).toBe(0o600);

    expect(await removeBot("demo")).toBe(true);
    expect(await getBot("demo")).toBeUndefined();
  });

  it("prefers environment credentials over the store", async () => {
    await addBot({ alias: "env-demo", appId: "store-id", appSecret: "store-secret" });
    process.env.QQBOT_APP_ID = "env-id";
    process.env.QQBOT_APP_SECRET = "env-secret";
    const resolved = await resolveCredentials({ alias: "env-demo" });
    expect(resolved.appId).toBe("env-id");
    expect(resolved.source).toBe("env");
  });

  it("switches the default bot", async () => {
    await addBot({ alias: "a", appId: "a-id", appSecret: "a-secret" });
    await addBot({ alias: "b", appId: "b-id", appSecret: "b-secret" });
    await setDefaultBot("b");
    expect(await getDefaultBotAlias()).toBe("b");
  });
});
