import { createAppFromConfig } from "@qqbot-kit/core";

const { app } = await createAppFromConfig();

process.once("SIGINT", () => {
  void app.stop();
});
process.once("SIGTERM", () => {
  void app.stop();
});

await app.start();
await app.wait();
