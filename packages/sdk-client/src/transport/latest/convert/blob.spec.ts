import { describe, expect, it } from "vitest";

import { decodeBlob, encodeBlob } from "./blob.js";

describe("decodeBlob", () => {
  it("distinguishes missing input from an empty blob", () => {
    expect(decodeBlob(undefined)).toBeUndefined();
    expect(decodeBlob("")).toEqual(new Uint8Array());
  });

  it("decodes base64 to the original bytes", () => {
    expect(decodeBlob("6Q==")).toEqual(Uint8Array.of(0xe9));
  });
});

describe("encodeBlob", () => {
  it("encodes strings as UTF-8", () => {
    expect(encodeBlob("é")).toBe("w6k=");
    expect(encodeBlob("€")).toBe("4oKs");
  });

  it("preserves the original bytes of a typed-array view", () => {
    const bytes = Uint8Array.of(0x61, 0xe9, 0x62).subarray(1, 2);
    expect(encodeBlob(bytes)).toBe("6Q==");
  });

  it("encodes large byte arrays", () => {
    const bytes = new Uint8Array(300_000).fill(0xff);
    expect(encodeBlob(bytes)).toBe("/".repeat(400_000));
  });
});
