#!/usr/bin/env node
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = join(root, "docs");
const extraFiles = ["README.md", "README.en.md", "AGENTS.md"].map((name) => join(root, name));

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

const files = [...(await walk(docsDir)), ...extraFiles];
const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
const missing = [];
const oddFences = [];
let linkCount = 0;

for (const file of files) {
  const text = await readFile(file, "utf8");
  if ((text.match(/```/g) ?? []).length % 2 !== 0) oddFences.push(relative(root, file));
  for (const match of text.matchAll(linkPattern)) {
    const raw = match[1].trim();
    if (/^(https?:|mailto:|#|data:)/.test(raw)) continue;
    const target = raw.split("#", 1)[0];
    if (!target) continue;
    linkCount += 1;
    if (!(await exists(resolve(dirname(file), target)))) {
      missing.push({ file: relative(root, file), target });
    }
  }
}

const zh = files.filter((file) => file.includes(`${join("docs", "zh")}`)).length;
const en = files.filter((file) => file.includes(`${join("docs", "en")}`)).length;

console.log(`检查文件：${files.length}（中文 ${zh}，英文 ${en}）`);
console.log(`检查链接：${linkCount}`);
console.log(`代码块配对：${oddFences.length === 0 ? "通过" : "失败"}`);
console.log(`缺失链接：${missing.length}`);

for (const item of missing) console.log(`  MISSING ${item.file} -> ${item.target}`);
for (const file of oddFences) console.log(`  ODD FENCE ${file}`);

if (missing.length > 0 || oddFences.length > 0) process.exitCode = 1;
