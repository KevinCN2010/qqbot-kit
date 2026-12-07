import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPlugin, createProject, listTemplates } from "../src/scaffold.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "qqbot-kit-scaffold-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("scaffold", () => {
  it("lists built-in templates", async () => {
    const templates = await listTemplates();
    const names = templates.map((item) => item.name);
    expect(names).toEqual(expect.arrayContaining(["basic", "webhook", "agent", "minimal", "js", "plugin"]));
  });

  it("creates a basic project without installing", async () => {
    const target = await createProject({
      name: "demo-bot",
      cwd: dir,
      template: "basic",
      install: false,
      git: false,
    });
    expect(existsSync(join(target, "qqbot.config.ts"))).toBe(true);
    expect(existsSync(join(target, "src/index.ts"))).toBe(true);
    expect(existsSync(join(target, "src/commands/ping.ts"))).toBe(true);
    const pkg = JSON.parse(await readFile(join(target, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const corePkg = JSON.parse(
      await readFile(new URL("../../core/package.json", import.meta.url), "utf8"),
    ) as { version: string };
    const cliPkg = JSON.parse(
      await readFile(new URL("../../cli/package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(pkg.dependencies["@qqbot-kit/core"]).toBe(`^${corePkg.version}`);
    expect(pkg.devDependencies["@qqbot-kit/cli"]).toBe(`^${cliPkg.version}`);
    const config = await readFile(join(target, "qqbot.config.ts"), "utf8");
    expect(config).toContain('alias: "default"');
  });

  it("creates a plugin package", async () => {
    const target = await createPlugin({ name: "@acme/test-plugin", cwd: dir, local: false });
    const pkg = JSON.parse(await readFile(join(target, "package.json"), "utf8")) as {
      name: string;
      qqbot: { kind: string };
    };
    expect(pkg.name).toBe("@acme/test-plugin");
    expect(pkg.qqbot.kind).toBe("plugin");
    expect(existsSync(join(target, "src/index.ts"))).toBe(true);
  });

  it("rejects unknown templates", async () => {
    await expect(
      createProject({ name: "bad", cwd: dir, template: "nope", install: false, git: false }),
    ).rejects.toThrow(/未知模板/);
  });

  it("rejects the unsupported webhook template", async () => {
    await expect(
      createProject({ name: "webhook-bot", cwd: dir, template: "webhook", install: false, git: false }),
    ).rejects.toThrow(/Webhook 模式暂时不支持/);
  });
});
