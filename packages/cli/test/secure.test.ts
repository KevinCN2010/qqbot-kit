import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "../src/secure.js";

describe("secure export", () => {
  it("encrypts and decrypts JSON", () => {
    const data = { bots: [{ alias: "demo", appSecret: "secret" }] };
    const envelope = encryptJson(data, "passphrase");
    expect(envelope.encrypted).toBe(true);
    expect(envelope.data).not.toContain("secret");
    expect(decryptJson(envelope, "passphrase")).toEqual(data);
  });

  it("rejects a wrong passphrase", () => {
    const envelope = encryptJson({ ok: true }, "right");
    expect(() => decryptJson(envelope, "wrong")).toThrow();
  });
});
