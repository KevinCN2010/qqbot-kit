import { defineConfig } from "@qqbot-kit/core";

export default defineConfig({
  bots: [
    {
      alias: "{{botAlias}}",
      transport: "websocket",
      intents: ["GROUP_AND_C2C_EVENT", "PUBLIC_GUILD_MESSAGES", "INTERACTION"],
    },
  ],
  middleware: {
    preset: "agent",
    mention: {
      requireMentionInGroup: true,
    },
    concurrency: {
      strategy: "queue",
      maxQueue: 20,
      maxProcessingMs: 300_000,
    },
  },
  commands: {
    prefix: "/",
  },
  plugins: {
    entries: ["./src/plugins/agent.ts"],
  },
  storage: {
    driver: "file",
    dir: ".qqbot",
  },
  logging: {
    level: "info",
    format: "pretty",
  },
});
