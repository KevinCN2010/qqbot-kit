import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CommandRegistry, defineCommand } from "@qqbot-kit/core";
import { createEventFactory, runCommand } from "../src/index.js";

describe("testing utilities", () => {
  it("runs a command and records replies", async () => {
    const registry = new CommandRegistry();
    registry.register(
      defineCommand({
        name: "echo",
        args: z.object({ text: z.string() }),
        async run(ctx) {
          await ctx.reply(ctx.args.text);
        },
      }),
    );
    const { replies } = await runCommand(registry, "/echo hello");
    expect(replies).toHaveLength(1);
    expect(replies[0]?.content).toBe("hello");
  });

  it("creates c2c and group events", () => {
    const factory = createEventFactory();
    expect(factory.c2c("hi").kind).toBe("c2c");
    expect(factory.group("hi").kind).toBe("group");
  });
});
