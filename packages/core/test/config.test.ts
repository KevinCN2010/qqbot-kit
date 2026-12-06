import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, normalizeBots } from "../src/config.js";

let dir: string;
const originalEnv = { ...process.env };

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "qqbot-kit-config-"));
});

afterEach(async () => {
  process.env = { ...originalEnv };
  await rm(dir, { recursive: true, force: true });
});

describe("config", () => {
  it("loads JSON config and normalizes bots", async () => {
    await writeFile(
      join(dir, "qqbot.config.json"),
      JSON.stringify({
        bots: [{ alias: "main", appId: "id", appSecret: "secret" }],
        storage: { driver: "memory" },
      }),
    );
    const loaded = await loadConfig({ cwd: dir });
    expect(loaded.path).toBe(join(dir, "qqbot.config.json"));
    const bots = normalizeBots(loaded.config);
    expect(bots).toHaveLength(1);
    expect(bots[0]?.alias).toBe("main");
    expect(bots[0]?.appId).toBe("id");
  });

  it("loads .env.local and applies env alias", async () => {
    await writeFile(
      join(dir, "qqbot.config.json"),
      JSON.stringify({ bots: [{ alias: "default", transport: "websocket" }] }),
    );
    await writeFile(join(dir, ".env.local"), "QQBOT_APP_ID=env-id\nQQBOT_APP_SECRET=env-secret\nQQBOT_BOT_ALIAS=opencode\n");
    const loaded = await loadConfig({ cwd: dir });
    const bots = normalizeBots(loaded.config);
    expect(bots[0]?.alias).toBe("opencode");
    expect(bots[0]?.appId).toBe("env-id");
    expect(bots[0]?.appSecret).toBe("env-secret");
  });

  it("merges qqbot.plugins.json", async () => {
    await writeFile(join(dir, "qqbot.config.json"), JSON.stringify({ bots: [{ appId: "id", appSecret: "secret" }] }));
    await writeFile(
      join(dir, "qqbot.plugins.json"),
      JSON.stringify({ plugins: ["@qqbot-kit/plugin-admin"], disabled: ["@qqbot-kit/plugin-health"] }),
    );
    const loaded = await loadConfig({ cwd: dir });
    expect(loaded.config.plugins?.entries).toContain("@qqbot-kit/plugin-admin");
    expect(loaded.config.plugins?.disabled).toContain("@qqbot-kit/plugin-health");
  });
});
