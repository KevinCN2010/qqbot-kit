import { defineConfig } from "@qqbot-kit/core";

export default defineConfig({
  bots: [
    {
      alias: "{{botAlias}}",
      transport: "webhook",
      webhook: {
        port: 8080,
        path: "/qqbot",
      },
      intents: ["GROUP_AND_C2C_EVENT", "PUBLIC_GUILD_MESSAGES", "INTERACTION"],
    },
  ],
  middleware: {
    preset: "standard",
  },
  commands: {
    prefix: "/",
  },
  plugins: {
    entries: [],
  },
  storage: {
    driver: "file",
    dir: ".qqbot",
  },
  logging: {
    level: "info",
    format: "json",
  },
});
