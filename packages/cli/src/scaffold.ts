import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CORE_VERSION } from "@qqbot-kit/core";
import { createJiti } from "jiti";
import { CliError, printLine, printSuccess } from "./output.js";
import { ensureGitignore, projectPackageManager, run, writeEnvFile } from "./context.js";

const require = createRequire(import.meta.url);
const CLI_VERSION = (require("../package.json") as { version: string }).version;

export interface TemplateManifest {
  name: string;
  description: string;
  language: "ts" | "js";
  transport: "websocket" | "webhook" | "none";
  unsupported?: boolean;
  unsupportedReason?: string;
  files?: string[];
  ignore?: string[];
}

export interface CreateProjectOptions {
  name: string;
  dir?: string;
  cwd: string;
  template?: string;
  packageManager?: "pnpm" | "npm" | "yarn";
  botAlias?: string;
  install?: boolean;
  git?: boolean;
  force?: boolean;
  local?: boolean;
  description?: string;
}

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".mts",
  ".js",
  ".mjs",
  ".json",
  ".md",
  ".yml",
  ".yaml",
  ".txt",
  ".example",
  ".gitignore",
  ".npmignore",
]);

function templatesDir(): string {
  const candidates = [
    fileURLToPath(new URL("../templates/", import.meta.url)),
    fileURLToPath(new URL("../../../templates/", import.meta.url)),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new CliError("未找到模板目录。请重新安装 @qqbot-kit/cli。", "NOT_FOUND");
}

export async function listTemplates(): Promise<TemplateManifest[]> {
  const root = templatesDir();
  const entries = await readdir(root, { withFileTypes: true });
  const templates: TemplateManifest[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = join(root, entry.name, "template.json");
    if (!existsSync(manifestPath)) continue;
    templates.push(JSON.parse(await readFile(manifestPath, "utf8")) as TemplateManifest);
  }
  return templates;
}

async function loadTemplate(name: string): Promise<{ manifest: TemplateManifest; dir: string }> {
  const root = templatesDir();
  const dir = join(root, name);
  const manifestPath = join(dir, "template.json");
  if (!existsSync(manifestPath)) {
    const available = (await listTemplates()).map((item) => item.name).join(", ");
    throw new CliError(`未知模板：${name}。可用模板：${available}`, "USAGE");
  }
  return {
    manifest: JSON.parse(await readFile(manifestPath, "utf8")) as TemplateManifest,
    dir,
  };
}

function renderString(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (_all, key: string) => values[key] ?? "");
}

function isTextFile(path: string): boolean {
  const ext = extname(path);
  if (TEXT_EXTENSIONS.has(ext)) return true;
  const name = basename(path);
  return name === ".gitignore" || name === ".npmignore" || name === ".env.example" || name === "Dockerfile";
}

async function copyTemplateFiles(
  source: string,
  target: string,
  values: Record<string, string>,
  skip: Set<string>,
): Promise<void> {
  const entries = await readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    if (skip.has(entry.name)) continue;
    const sourcePath = join(source, entry.name);
    const targetPath = join(target, entry.name);
    if (entry.isDirectory()) {
      await mkdir(targetPath, { recursive: true });
      await copyTemplateFiles(sourcePath, targetPath, values, skip);
      continue;
    }
    if (!entry.isFile()) continue;
    if (isTextFile(sourcePath)) {
      const text = await readFile(sourcePath, "utf8");
      await writeFile(targetPath, renderString(text, values), { mode: 0o644 });
    } else {
      await cp(sourcePath, targetPath);
    }
  }
}

async function isDirectoryEmpty(path: string): Promise<boolean> {
  if (!existsSync(path)) return true;
  const info = await stat(path);
  if (!info.isDirectory()) return false;
  return (await readdir(path)).length === 0;
}

function repoRoot(): string {
  return fileURLToPath(new URL("../../../", import.meta.url));
}

export async function createProject(options: CreateProjectOptions): Promise<string> {
  const templateName = options.template ?? "basic";
  const { manifest, dir: templateDir } = await loadTemplate(templateName);
  if (manifest.unsupported) {
    throw new CliError(manifest.unsupportedReason ?? `模板 ${templateName} 暂时不支持`, "USAGE");
  }
  const target = resolve(options.cwd, options.dir ?? options.name);

  if (!(await isDirectoryEmpty(target)) && !options.force) {
    throw new CliError(`目标目录非空：${target}。使用 --force 覆盖。`, "CONFLICT");
  }

  const packageManager = options.packageManager ?? projectPackageManager(options.cwd);
  const coreVersion = options.local ? `file:${join(repoRoot(), "packages/core")}` : `^${CORE_VERSION}`;
  const testingVersion = options.local ? `file:${join(repoRoot(), "packages/testing")}` : `^${CLI_VERSION}`;
  const cliVersion = options.local ? `file:${join(repoRoot(), "packages/cli")}` : `^${CLI_VERSION}`;
  const values: Record<string, string> = {
    name: options.name,
    description: options.description ?? `${options.name} — QQ 官方机器人`,
    displayName: options.name,
    botAlias: options.botAlias ?? "default",
    coreVersion,
    testingVersion,
    cliVersion,
    sdkVersion: "^1.1.0",
    packageManager,
  };

  await mkdir(target, { recursive: true });
  await copyTemplateFiles(templateDir, target, values, new Set(["template.json", "node_modules", "dist", ".git"]));

  // Local development: point testing at the workspace package as well.
  const packageJsonPath = join(target, "package.json");
  if (existsSync(packageJsonPath)) {
    const pkg = JSON.parse(await readFile(packageJsonPath, "utf8")) as Record<string, unknown>;
    const devDeps = (pkg.devDependencies ?? {}) as Record<string, string>;
    if (devDeps["@qqbot-kit/testing"]) devDeps["@qqbot-kit/testing"] = testingVersion;
    pkg.devDependencies = devDeps;
    await writeFile(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`);
  }

  await writeEnvFile(target, { QQBOT_BOT_ALIAS: values.botAlias! });
  await ensureGitignore(target, ["node_modules", "dist", ".env", ".env.local", ".qqbot", "coverage"]);

  if (options.git !== false) {
    await run("git", ["init", "-q"], target).catch(() => 1);
  }

  if (options.install !== false) {
    printLine(`安装依赖（${packageManager}）…`);
    const code = await run(packageManager, ["install"], target);
    if (code !== 0) throw new CliError(`依赖安装失败（退出码 ${code}）`, "GENERAL");
  }

  printSuccess(`项目已创建：${target}`);
  printLine("");
  printLine("下一步：");
  printLine(`  cd ${target}`);
  printLine("  qqbot bot bind");
  printLine("  qqbot project link <alias> --export-env");
  printLine(`  ${packageManager} dev`);
  return target;
}

export async function initProject(options: {
  cwd: string;
  template?: string;
  force?: boolean;
  botAlias?: string;
  local?: boolean;
}): Promise<void> {
  const target = options.cwd;
  const configPath = join(target, "qqbot.config.ts");
  if (existsSync(configPath) && !options.force) {
    throw new CliError("当前目录已有 qqbot.config.ts，使用 --force 覆盖。", "CONFLICT");
  }
  const { dir: templateDir } = await loadTemplate(options.template ?? "basic");
  const coreVersion = options.local ? `file:${join(repoRoot(), "packages/core")}` : `^${CORE_VERSION}`;
  const testingVersion = options.local ? `file:${join(repoRoot(), "packages/testing")}` : `^${CLI_VERSION}`;
  const values: Record<string, string> = {
    name: basename(target),
    description: `${basename(target)} — QQ 官方机器人`,
    displayName: basename(target),
    botAlias: options.botAlias ?? "default",
    coreVersion,
    testingVersion,
    cliVersion: options.local ? `file:${join(repoRoot(), "packages/cli")}` : `^${CLI_VERSION}`,
    sdkVersion: "^1.1.0",
    packageManager: "pnpm",
  };

  for (const relative of ["qqbot.config.ts", "src/index.ts", "src/commands/ping.ts", "src/plugins/welcome.ts"]) {
    const source = join(templateDir, relative);
    if (!existsSync(source)) continue;
    const targetPath = join(target, relative);
    if (existsSync(targetPath)) continue;
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, renderString(await readFile(source, "utf8"), values));
  }

  const packageJsonPath = join(target, "package.json");
  if (existsSync(packageJsonPath)) {
    const pkg = JSON.parse(await readFile(packageJsonPath, "utf8")) as Record<string, unknown>;
    const deps = (pkg.dependencies ?? {}) as Record<string, string>;
    deps["@qqbot-kit/core"] = coreVersion;
    deps["@tencent-connect/qqbot-nodejs"] = "^1.1.0";
    pkg.dependencies = deps;
    const scripts = (pkg.scripts ?? {}) as Record<string, string>;
    scripts.dev ??= "qqbot dev";
    scripts.build ??= "qqbot build";
    scripts.start ??= "qqbot start";
    pkg.scripts = scripts;
    await writeFile(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`);
  }

  await writeEnvFile(target, { QQBOT_BOT_ALIAS: values.botAlias! });
  printSuccess("项目已初始化。");
  printLine("下一步：qqbot bot bind && qqbot project link <alias> --export-env");
}

export async function createPlugin(options: {
  name: string;
  cwd: string;
  dir?: string;
  description?: string;
  local?: boolean;
}): Promise<string> {
  const target = resolve(options.cwd, options.dir ?? options.name);
  if (!(await isDirectoryEmpty(target))) {
    throw new CliError(`目标目录非空：${target}`, "CONFLICT");
  }
  const { dir: templateDir } = await loadTemplate("plugin");
  const coreVersion = options.local ? `file:${join(repoRoot(), "packages/core")}` : `^${CORE_VERSION}`;
  const values: Record<string, string> = {
    name: options.name,
    displayName: options.name,
    description: options.description ?? `${options.name} — qqbot-kit 插件`,
    coreVersion,
    testingVersion: options.local ? `file:${join(repoRoot(), "packages/testing")}` : `^${CLI_VERSION}`,
    cliVersion: options.local ? `file:${join(repoRoot(), "packages/cli")}` : `^${CLI_VERSION}`,
    sdkVersion: "^1.1.0",
    botAlias: "default",
    packageManager: "pnpm",
  };
  await mkdir(target, { recursive: true });
  await copyTemplateFiles(templateDir, target, values, new Set(["template.json"]));
  printSuccess(`插件已创建：${target}`);
  return target;
}

export async function templateManifest(name: string): Promise<TemplateManifest> {
  return (await loadTemplate(name)).manifest;
}
