import { CommandRegistry, Container, token } from "@qqbot-kit/core";
import { runCommand } from "@qqbot-kit/testing";
import { beforeEach, describe, expect, it } from "vitest";
import plugin, { resetLabState } from "../src/index.js";
import { LAB_SERVICE } from "../src/service.js";

function createMemoryStorage() {
  const map = new Map<string, unknown>();
  return {
    async get<T>(key: string) {
      return map.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T) {
      map.set(key, value);
    },
    async delete(key: string) {
      return map.delete(key);
    },
    async has(key: string) {
      return map.has(key);
    },
    async keys(prefix = "") {
      return [...map.keys()].filter((key) => key.startsWith(prefix));
    },
  };
}

function setup() {
  resetLabState();
  const commands = new CommandRegistry();
  const storage = createMemoryStorage();
  const container = new Container();

  plugin.apply(
    {
      commands,
      storage,
      container,
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
      config: {},
      middleware: { use: () => undefined, list: () => [] },
      events: {
        on: () => () => undefined,
        once: () => () => undefined,
        off: () => undefined,
        emit: async () => undefined,
      },
      effect: () => undefined,
      provide: (name: string, value: unknown) => container.value(token(name), value),
      resolve: (name: string) => container.resolve(token(name)),
      app: {},
    } as never,
    { greeting: "lab ready", owners: [] },
  );

  return { commands, storage, container };
}

describe("plugin-lab", () => {
  beforeEach(() => {
    resetLabState();
  });

  it("provides its own service", async () => {
    const { commands } = setup();
    const { replies } = await runCommand(commands, "/lab-service");
    expect(replies[0]?.content).toContain("pong from lab-service");
    expect(replies[0]?.content).toContain("add=5");
  });

  it("parses positional arguments", async () => {
    const { commands } = setup();
    const { replies } = await runCommand(commands, "/lab-echo hello");
    expect(replies[0]?.content).toBe("lab ready: hello");
  });

  it("parses options", async () => {
    const { commands } = setup();
    const { replies } = await runCommand(commands, "/lab-options --times 2 --upper");
    expect(replies[0]?.content).toBe("LAB-OPTIONS\nLAB-OPTIONS");
  });

  it("uses plugin storage", async () => {
    const { commands } = setup();
    const { replies } = await runCommand(commands, "/lab-storage");
    expect(replies[0]?.content).toContain('"has": true');
    expect(replies[0]?.content).toContain('"after": false');
  });

  it("reports errors", async () => {
    const { commands } = setup();
    const { replies } = await runCommand(commands, "/lab-error");
    expect(replies[0]?.content).toContain("lab intentional error");
  });
});
