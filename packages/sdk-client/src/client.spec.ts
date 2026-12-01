import { describe, expect, it } from "vitest";

import { Client } from "@/client.js";
import { UnsupportedVersionError } from "@/errors/index.js";
import { Version } from "@/version.js";

describe("Client.connect", () => {
  it("rejects instances older than Caido 0.59.1", async () => {
    const client = new Client({
      url: "http://127.0.0.1:8080",
      version: Version.of("0.59.0"),
    });

    await expect(client.connect({ ready: false })).rejects.toThrow(
      UnsupportedVersionError,
    );
  });
});
