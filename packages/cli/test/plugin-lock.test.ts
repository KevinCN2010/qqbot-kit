import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  entrySpec,
  isLocalSpec,
  readLock,
  refreshLockEntry,
  resolveLockEntry,
  splitSpec,
  writeLock,
} from "../src/plugin-lock.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "qqbot-kit-lock-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("plugin lock", () => {
  it("parses specs", () => {
    expect(splitSpec("@qqbot-kit/plugin-admin@^0.1.0")).toEqual({
      name: "@qqbot-kit/plugin-admin",
      range: "^0.1.0",
    });
    expect(splitSpec("qqbot-kit-plugin-demo")).toEqual({ name: "qqbot-kit-plugin-demo" });
    expect(isLocalSpec("./plugin")).toBe(true);
    expect(isLocalSpec("file:/tmp/plugin")).toBe(true);
    expect(isLocalSpec("@qqbot-kit/plugin-admin")).toBe(false);
    expect(entrySpec({ package: "@qqbot-kit/plugin-admin" })).toBe("@qqbot-kit/plugin-admin");
  });

  it("writes and reads a lockfile", async () => {
    await writeLock(dir, {
      lockfileVersion: 1,
      core: "0.1.0",
      plugins: {
        "@qqbot-kit/plugin-admin": { spec: "@qqbot-kit/plugin-admin", version: "0.1.0" },
      },
    });
    const lock = await readLock(dir);
    expect(lock.core).toBe("0.1.0");
    expect(lock.plugins["@qqbot-kit/plugin-admin"]?.version).toBe("0.1.0");
  });

  it("locks a local plugin", async () => {
    const pluginDir = join(dir, "local-plugin");
    await mkdir(pluginDir, { recursive: true });
    await writeFile(
      join(pluginDir, "package.json"),
      JSON.stringify({ name: "@acme/local-plugin", version: "1.2.3", main: "index.js" }),
    );
    const { name, entry } = await resolveLockEntry(dir, "./local-plugin");
    expect(name).toBe("@acme/local-plugin");
    expect(entry.version).toBe("1.2.3");
    expect(entry.local).toBe(true);
    expect(entry.path).toBe(pluginDir);

    await refreshLockEntry(dir, "./local-plugin");
    const lock = await readLock(dir);
    expect(lock.plugins["@acme/local-plugin"]?.path).toBe(pluginDir);
    expect(JSON.parse(await readFile(join(dir, "qqbot.lock.json"), "utf8")).lockfileVersion).toBe(1);
  });
});
