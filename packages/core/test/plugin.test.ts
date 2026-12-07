import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CommandRegistry } from "../src/commands.js";
import { Container } from "../src/container.js";
import { EventBus } from "../src/events.js";
import { noopLogger } from "../src/logger.js";
import { PluginManager, createMiddlewareRegistry } from "../src/plugin.js";
import { createStorage } from "../src/storage.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "qqbot-kit-plugin-"));
});

afterEach(async () => {
  delete (globalThis as { __qqbotCleaned?: boolean }).__qqbotCleaned;
  await rm(dir, { recursive: true, force: true });
});

describe("plugin manager", () => {
  it("loads a local plugin, registers commands and runs cleanup", async () => {
    await writeFile(
      join(dir, "plugin.ts"),
      `export default {
  name: "local-demo",
  apply(ctx) {
    ctx.commands.register({
      name: "hello",
      async run(c) { await c.reply("hi"); },
    });
    ctx.effect(() => { globalThis.__qqbotCleaned = true; });
  },
};
`,
    );

    const commands = new CommandRegistry();
    const manager = new PluginManager({
      cwd: dir,
      container: new Container(),
      logger: noopLogger,
      commands,
      events: new EventBus(),
      storage: createStorage({ driver: "memory" }),
      middleware: createMiddlewareRegistry(),
      config: { bots: [] },
      app: {},
      coreVersion: "0.1.0",
      scope: "app",
    });

    const loaded = await manager.load(["./plugin.ts"]);
    expect(loaded.map((item) => item.name)).toContain("local-demo");
    expect(commands.get("hello")).toBeDefined();

    await manager.stop();
    expect((globalThis as { __qqbotCleaned?: boolean }).__qqbotCleaned).toBe(true);
  });

  it("resolves a package whose exports map omits package.json", async () => {
    await writeFile(
      join(dir, "package.json"),
      JSON.stringify({ name: "test-project", private: true, type: "module" }),
    );
    const pluginDir = join(dir, "node_modules", "exports-plugin");
    await mkdir(join(pluginDir, "dist"), { recursive: true });
    await writeFile(
      join(pluginDir, "package.json"),
      JSON.stringify({
        name: "exports-plugin",
        version: "1.0.0",
        type: "module",
        exports: { ".": "./dist/index.js" },
      }),
    );
    await writeFile(
      join(pluginDir, "dist", "index.js"),
      `export default {
  name: "exports-plugin",
  apply(ctx) {
    ctx.commands.register({ name: "exports-ping", run: () => "pong" });
  },
};
`,
    );

    const commands = new CommandRegistry();
    const manager = new PluginManager({
      cwd: dir,
      container: new Container(),
      logger: noopLogger,
      commands,
      events: new EventBus(),
      storage: createStorage({ driver: "memory" }),
      middleware: createMiddlewareRegistry(),
      config: { bots: [] },
      app: {},
      coreVersion: "0.1.4",
      scope: "app",
    });

    const loaded = await manager.load(["exports-plugin"]);
    expect(loaded.map((item) => item.name)).toContain("exports-plugin");
    expect(commands.get("exports-ping")).toBeDefined();
  });

  it("rejects a missing plugin", async () => {
    const manager = new PluginManager({
      cwd: dir,
      container: new Container(),
      logger: noopLogger,
      commands: new CommandRegistry(),
      events: new EventBus(),
      storage: createStorage({ driver: "memory" }),
      middleware: createMiddlewareRegistry(),
      config: { bots: [] },
      app: {},
      coreVersion: "0.1.0",
      scope: "app",
    });
    await expect(manager.load(["./missing.ts"])).rejects.toThrow(/插件入口不存在/);
  });
});
