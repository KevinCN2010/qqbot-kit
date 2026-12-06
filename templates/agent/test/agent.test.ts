import { describe, expect, it } from "vitest";
import { echoProvider } from "../src/agent/provider.js";

describe("agent template", () => {
  it("streams a reply", async () => {
    let last = "";
    for await (const partial of echoProvider.stream("hi")) last = partial;
    expect(last).toContain("收到：hi");
  });
});
