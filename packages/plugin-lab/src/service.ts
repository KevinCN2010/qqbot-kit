import { definePlugin } from "@qqbot-kit/core";

export const LAB_SERVICE = "lab-service";

export interface LabService {
  ping(): string;
  add(a: number, b: number): number;
}

export default definePlugin({
  name: "@qqbot-kit/plugin-lab-service",
  provide: [LAB_SERVICE],
  apply(ctx) {
    ctx.provide(LAB_SERVICE, {
      ping: () => "pong from lab-service",
      add: (a: number, b: number) => a + b,
    } satisfies LabService);
  },
});
