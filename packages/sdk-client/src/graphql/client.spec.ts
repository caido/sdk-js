import { parse } from "graphql";
import { afterEach, describe, expect, it } from "vitest";

import { AuthManager } from "@/auth/index.js";
import { GraphQLClient } from "@/graphql/client.js";
import {
  silentLogger,
  startTestServer,
  stopTestServers,
} from "@/testing/server.js";

const USER_AGENT = "my-tool/1.2.0";

const createGraphQLClient = (url: string) =>
  new GraphQLClient(
    url,
    new AuthManager(url, silentLogger),
    silentLogger,
    undefined,
    USER_AGENT,
  );

describe("GraphQLClient", () => {
  afterEach(() => {
    stopTestServers();
  });

  it("sends the user agent on queries", async () => {
    const server = await startTestServer({ data: { __typename: "QueryRoot" } });

    await createGraphQLClient(server.url).query(parse("query { __typename }"));

    expect(server.requests).toMatchObject([
      { path: "/graphql", headers: { "user-agent": USER_AGENT } },
    ]);
  });

  it("sends the user agent on the WebSocket handshake", async () => {
    const server = await startTestServer({});

    const subscription = createGraphQLClient(server.url)
      .subscribe(parse("subscription { __typename }"))
      [Symbol.asyncIterator]();
    void subscription.next().catch(() => undefined);

    const headers = await server.upgrade;
    await subscription.return?.();

    expect(headers["user-agent"]).toBe(USER_AGENT);
  });
});
