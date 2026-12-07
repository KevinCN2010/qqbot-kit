import { CommandRegistry } from "@qqbot-kit/core";
import { runCommand } from "@qqbot-kit/testing";
import { describe, expect, it } from "vitest";
import plugin from "../src/index.js";
import { getFortune } from "../src/fortune.js";
import { evaluateGuess } from "../src/guess.js";
import { hashString, pick, randomInt, stableScore } from "../src/random.js";
import { judgeRps, parseRpsHand } from "../src/rps.js";
import { isDestinedPair } from "../src/ship.js";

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
  const registry = new CommandRegistry();
  const storage = createMemoryStorage();
  plugin.apply(
    {
      commands: registry,
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      },
      storage,
      effect: () => undefined,
      config: {},
      events: {
        on: () => () => undefined,
        once: () => () => undefined,
        off: () => undefined,
        emit: async () => undefined,
      },
      middleware: { use: () => undefined, list: () => [] },
      app: {},
      container: {},
      provide: () => undefined,
      resolve: async () => undefined,
    } as never,
    {},
  );
  return { registry, storage };
}

describe("random helpers", () => {
  it("picks the first and last item", () => {
    expect(pick(["a", "b", "c"], () => 0)).toBe("a");
    expect(pick(["a", "b", "c"], () => 0.999)).toBe("c");
  });

  it("throws on an empty list", () => {
    expect(() => pick([], () => 0)).toThrow();
  });

  it("keeps randomInt within bounds", () => {
    expect(randomInt(1, 6, () => 0)).toBe(1);
    expect(randomInt(1, 6, () => 0.999)).toBe(6);
    expect(randomInt(6, 1, () => 0)).toBe(1);
  });

  it("hashes stably", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });

  it("keeps stableScore in range", () => {
    for (const input of ["", "a", "hello", "你好"]) {
      const score = stableScore(input);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });
});

describe("fortune", () => {
  it("is stable for the same seed", () => {
    expect(getFortune("user:2026-12-07")).toEqual(getFortune("user:2026-12-07"));
  });

  it("returns complete fields", () => {
    const fortune = getFortune("seed");
    expect(fortune.score).toBeGreaterThanOrEqual(0);
    expect(fortune.score).toBeLessThanOrEqual(100);
    expect(fortune.level).toBeTruthy();
    expect(fortune.good).toBeTruthy();
    expect(fortune.bad).toBeTruthy();
    expect(fortune.luckyNumber).toBeGreaterThanOrEqual(1);
    expect(fortune.luckyNumber).toBeLessThanOrEqual(9);
  });
});

describe("rps", () => {
  it("parses aliases", () => {
    expect(parseRpsHand("石头")).toBe("rock");
    expect(parseRpsHand("剪刀")).toBe("scissors");
    expect(parseRpsHand("布")).toBe("paper");
    expect(parseRpsHand("rock")).toBe("rock");
    expect(parseRpsHand("unknown")).toBeUndefined();
  });

  it("judges results", () => {
    expect(judgeRps("rock", "scissors")).toBe("win");
    expect(judgeRps("rock", "paper")).toBe("lose");
    expect(judgeRps("paper", "paper")).toBe("draw");
  });
});

describe("ship", () => {
  it("matches destined pairs regardless of order and case", () => {
    expect(isDestinedPair("lyl", "lty")).toBe(true);
    expect(isDestinedPair("LTY", "LYL")).toBe(true);
    expect(isDestinedPair("liyilei", "luotianyan")).toBe(true);
    expect(isDestinedPair("罗天燕", "李毅磊")).toBe(true);
    expect(isDestinedPair("燕子", "燕随")).toBe(true);
    expect(isDestinedPair("lyl", "someone")).toBe(false);
  });
});

describe("guess", () => {
  it("evaluates guesses", () => {
    expect(evaluateGuess(50, 25)).toBe("low");
    expect(evaluateGuess(50, 75)).toBe("high");
    expect(evaluateGuess(50, 50)).toBe("correct");
  });
});

describe("commands", () => {
  it("rolls a dice", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/dice");
    expect(replies[0]?.content).toMatch(/你掷出了 \d+（1-6）/);
  });

  it("chooses from options", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/choose 火锅 烧烤");
    expect(replies[0]?.content).toMatch(/^我选：(火锅|烧烤)$/);
  });

  it("plays rock paper scissors", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/rps 石头");
    expect(replies[0]?.content).toContain("你出石头");
  });

  it("returns a fortune", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/fortune");
    expect(replies[0]?.content).toContain("今日运势");
  });

  it("locks destined pairs at 100%", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/ship lty lyl");
    expect(replies[0]?.content).toContain("100%");
    expect(replies[0]?.content).toContain("锁死");
    expect(replies[0]?.content).toContain("99");
  });

  it("locks Chinese destined pairs at 100%", async () => {
    const { registry } = setup();
    const { replies } = await runCommand(registry, "/ship 罗天燕 李毅磊");
    expect(replies[0]?.content).toContain("100%");
  });

  it("starts and stops a guess game", async () => {
    const { registry } = setup();
    const start = await runCommand(registry, "/guess");
    expect(start.replies[0]?.content).toContain("1-100");
    const stop = await runCommand(registry, "/guess stop");
    expect(stop.replies[0]?.content).toContain("本局已结束");
  });
});
