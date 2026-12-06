#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const cli = require.resolve("@qqbot-kit/cli");
const args = process.argv.slice(2);
const command = args[0] === "plugin" ? args : ["create", ...args];

const child = spawn(process.execPath, [cli, ...command], {
  stdio: "inherit",
  env: process.env,
});

child.on("error", (error) => {
  process.stderr.write(`create-qqbot-kit: ${error.message}\n`);
  process.exit(1);
});
child.on("close", (code) => {
  process.exit(code ?? 1);
});
