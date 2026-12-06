import { describe, expect, it } from "vitest";

describe("{{name}}", () => {
  it("is a plugin", async () => {
    const mod = await import("../src/index.js");
    expect(mod.default.name).toBe("{{name}}");
    expect(typeof mod.default.apply).toBe("function");
  });
});
