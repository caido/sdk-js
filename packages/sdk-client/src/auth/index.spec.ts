import { afterEach, describe, expect, it } from "vitest";

import { AuthManager } from "@/auth/index.js";
import {
  silentLogger,
  startTestServer,
  stopTestServers,
} from "@/testing/server.js";

const USER_AGENT = "my-tool/1.2.0";

describe("AuthManager", () => {
  afterEach(() => {
    stopTestServers();
  });

  it("sends the user agent on instance login requests", async () => {
    const server = await startTestServer({ data: null });
    const auth = new AuthManager(
      server.url,
      silentLogger,
      { pat: "caido_test" },
      undefined,
      USER_AGENT,
    );

    await auth.authenticate().catch(() => undefined);

    expect(server.requests[0]).toMatchObject({
      path: "/graphql",
      headers: { "user-agent": USER_AGENT },
    });
  });
});
