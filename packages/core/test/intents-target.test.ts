import { describe, expect, it } from "vitest";
import { describeIntents, resolveIntents, INTENT_BITS } from "../src/intents.js";
import { parseTarget } from "../src/target.js";

describe("intents", () => {
  it("resolves names and numbers", () => {
    expect(resolveIntents(["GROUP_AND_C2C_EVENT", "INTERACTION"])).toBe(
      INTENT_BITS.GROUP_AND_C2C_EVENT | INTENT_BITS.INTERACTION,
    );
    expect(resolveIntents(3)).toBe(3);
    expect(describeIntents(INTENT_BITS.INTERACTION)).toContain("INTERACTION");
  });

  it("rejects unknown intents", () => {
    expect(() => resolveIntents(["NOPE"])).toThrow(/未知 intents/);
  });
});

describe("targets", () => {
  it("parses c2c/group/channel/dm", () => {
    expect(parseTarget("c2c:abc")).toEqual({ scope: "c2c", id: "abc" });
    expect(parseTarget("group:g1")).toEqual({ scope: "group", id: "g1" });
    expect(parseTarget("channel:c1")).toEqual({ scope: "channel", id: "c1" });
    expect(parseTarget("dm:d1")).toEqual({ scope: "dm", id: "d1" });
  });

  it("rejects malformed targets", () => {
    expect(() => parseTarget("abc")).toThrow(/目标格式无效/);
    expect(() => parseTarget("nope:1")).toThrow(/未知目标类型/);
  });
});
