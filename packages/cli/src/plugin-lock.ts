import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type { PluginEntry } from "@qqbot-kit/core";
import { capture } from "./context.js";

export interface PluginLockEntry {
  spec: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  path?: string;
  local?: boolean;
}

export interface PluginLockData {
  lockfileVersion: 1;
  core: string;
  plugins: Record<string, PluginLockEntry>;
}

export interface PluginsManifest {
  $schema?: string;
  plugins: PluginEntry[];
  disabled?: string[];
  options?: Record<string, Record<string, unknown>>;
}

export function lockfilePath(cwd: string): string {
  return join(cwd, "qqbot.lock.json");
}

export function splitSpec(spec: string): { name: string; range?: string } {
  if (spec.startsWith("@")) {
    const at = spec.indexOf("@", 1);
    if (at > 0) return { name: spec.slice(0, at), range: spec.slice(at + 1) };
    return { name: spec };
  }
  const at = spec.indexOf("@");
  if (at > 0) return { name: spec.slice(0, at), range: spec.slice(at + 1) };
  return { name: spec };
}

export function isLocalSpec(spec: string): boolean {
  return (
    spec.startsWith(".") ||
    spec.startsWith("/") ||
    spec.startsWith("file:") ||
    spec.startsWith("link:")
  );
}

export function entrySpec(entry: PluginEntry): string {
  return typeof entry === "string" ? entry : entry.package;
}

export async function coreVersion(cwd: string): Promise<string> {
  try {
    const pkg = JSON.parse(await readFile(join(cwd, "node_modules", "@qqbot-kit", "core", "package.json"), "utf8")) as {
      version?: string;
    };
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export async function readLock(cwd: string): Promise<PluginLockData> {
  const path = lockfilePath(cwd);
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as Partial<PluginLockData>;
    return {
      lockfileVersion: 1,
      core: parsed.core ?? (await coreVersion(cwd)),
      plugins: parsed.plugins ?? {},
    };
  } catch {
    return {
      lockfileVersion: 1,
      core: await coreVersion(cwd),
      plugins: {},
    };
  }
}

export async function writeLock(cwd: string, lock: PluginLockData): Promise<void> {
  await writeFile(
    lockfilePath(cwd),
    `${JSON.stringify(
      {
        lockfileVersion: 1,
        core: lock.core,
        plugins: Object.fromEntries(
          Object.entries(lock.plugins).sort(([a], [b]) => a.localeCompare(b)),
        ),
      },
      null,
      2,
    )}\n`,
  );
}

async function npmField(cwd: string, spec: string, field: string): Promise<string | undefined> {
  const result = await capture("npm", ["view", spec, field, "--json"], cwd);
  if (result.code !== 0) return undefined;
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    return typeof parsed === "string" ? parsed : undefined;
  } catch {
    return result.stdout.trim() || undefined;
  }
}

export async function resolveLockEntry(
  cwd: string,
  spec: string,
): Promise<{ name: string; entry: PluginLockEntry }> {
  if (isLocalSpec(spec)) {
    const local =
      spec.startsWith("file:") || spec.startsWith("link:") ? spec.slice(5) : spec;
    const absolute = resolve(cwd, local);
    let name = spec;
    let version: string | undefined;
    try {
      const pkg = JSON.parse(await readFile(join(absolute, "package.json"), "utf8")) as {
        name?: string;
        version?: string;
      };
      name = pkg.name ?? name;
      version = pkg.version;
    } catch {
      // Local file plugins without package.json use the spec as the id.
    }
    return {
      name,
      entry: {
        spec,
        version,
        path: absolute,
        local: true,
        resolved: `file:${absolute}`,
      },
    };
  }

  const { name } = splitSpec(spec);
  let version: string | undefined;
  try {
    const pkg = JSON.parse(await readFile(join(cwd, "node_modules", name, "package.json"), "utf8")) as {
      version?: string;
    };
    version = pkg.version;
  } catch {
    version = undefined;
  }
  const resolved = version
    ? await npmField(cwd, `${name}@${version}`, "dist.tarball")
    : await npmField(cwd, name, "dist.tarball");
  const integrity = version
    ? await npmField(cwd, `${name}@${version}`, "dist.integrity")
    : await npmField(cwd, name, "dist.integrity");
  return {
    name,
    entry: {
      spec,
      version,
      resolved,
      integrity,
      local: false,
    },
  };
}

export async function refreshLockEntry(cwd: string, spec: string): Promise<void> {
  const lock = await readLock(cwd);
  const { name, entry } = await resolveLockEntry(cwd, spec);
  lock.core = await coreVersion(cwd);
  lock.plugins[name] = entry;
  await writeLock(cwd, lock);
}

export async function removeLockEntry(cwd: string, nameOrSpec: string): Promise<void> {
  const lock = await readLock(cwd);
  for (const key of Object.keys(lock.plugins)) {
    if (key === nameOrSpec || splitSpec(lock.plugins[key]!.spec).name === nameOrSpec) {
      delete lock.plugins[key];
    }
  }
  await writeLock(cwd, lock);
}

export async function readManifest(cwd: string): Promise<PluginsManifest> {
  const path = join(cwd, "qqbot.plugins.json");
  if (!existsSync(path)) return { plugins: [] };
  const parsed = JSON.parse(await readFile(path, "utf8")) as PluginsManifest;
  return {
    $schema: parsed.$schema ?? "https://qqbot-kit.dev/schema/plugins.json",
    plugins: Array.isArray(parsed.plugins) ? parsed.plugins : [],
    disabled: parsed.disabled ?? [],
    options: parsed.options ?? {},
  };
}

export async function writeManifest(cwd: string, manifest: PluginsManifest): Promise<void> {
  await writeFile(
    join(cwd, "qqbot.plugins.json"),
    `${JSON.stringify(
      {
        $schema: manifest.$schema ?? "https://qqbot-kit.dev/schema/plugins.json",
        plugins: manifest.plugins,
        disabled: manifest.disabled ?? [],
        options: manifest.options ?? {},
      },
      null,
      2,
    )}\n`,
  );
}

export function npmPackageFileName(name: string): string {
  return basename(name);
}
