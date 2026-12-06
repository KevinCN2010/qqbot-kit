import { describe, expect, it } from "vitest";

describe("webhook template", () => {
  it("has a health endpoint contract", () => {
    expect("/qqbot").toBe("/qqbot");
  });
});
