import { afterEach, describe, expect, it } from "vitest";

import { AuthManager } from "@/auth/index.js";
import { RestClient } from "@/rest/client.js";
import {
  silentLogger,
  startTestServer,
  stopTestServers,
} from "@/testing/server.js";

const USER_AGENT = "my-tool/1.2.0";

describe("RestClient", () => {
  afterEach(() => {
    stopTestServers();
  });

  it("sends the user agent on requests", async () => {
    const server = await startTestServer({
      name: "caido",
      version: "0.58.0",
      ready: true,
    });
    const rest = new RestClient(
      server.url,
      new AuthManager(server.url, silentLogger),
      silentLogger,
      undefined,
      USER_AGENT,
    );

    await rest.get("/health");

    expect(server.requests).toMatchObject([
      { path: "/health", headers: { "user-agent": USER_AGENT } },
    ]);
  });
});
