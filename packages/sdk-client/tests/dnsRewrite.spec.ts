import { describe, expect, it } from "vitest";

describe("DNSRewrite", () => {
  it("should be able to create a DNS rewrite resolving to an IP", async () => {
    const rewrite = await caido.dnsRewrite.create({
      allowlist: ["example.com"],
      denylist: [],
      resolution: { kind: "ip", ip: "127.0.0.1" },
    });

    expect(rewrite.allowlist).toEqual(["example.com"]);
    expect(rewrite.resolution).toEqual({ kind: "ip", ip: "127.0.0.1" });
  });
});
