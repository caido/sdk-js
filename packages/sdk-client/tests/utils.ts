import type { ID } from "graphql-ws";
import { ProxyAgent } from "undici";

import type { ReplaySessionHttp } from "@/index.js";
import {
  type Finding,
  type ReplayHttpRequestInput,
  ReplaySessionKind,
} from "@/types/index.js";

export const bytes = (text: string): Uint8Array => {
  return new TextEncoder().encode(text);
};

export const createMockRequest = async (): Promise<void> => {
  process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = "0";

  const instanceUrl =
    process.env["CAIDO_INSTANCE_URL"] ?? "http://localhost:8080";
  const dispatcher = new ProxyAgent(instanceUrl);

  await fetch(`https://perdu.com`, {
    method: "GET",
    // @ts-expect-error No types for undici
    dispatcher,
  });
};

export const createMockFinding = async (requestId: ID): Promise<Finding> => {
  return await caido.finding.create(requestId, {
    title: "Test Finding",
    description: "Test Description",
    reporter: "Test Reporter",
  });
};

/**
 * A request to the Caido instance under test, which answers on /health.
 */
export const instanceRequest = (path: string): ReplayHttpRequestInput => {
  const url = new URL(
    process.env["CAIDO_INSTANCE_URL"] ?? "http://localhost:8080",
  );
  return {
    raw: `GET ${path} HTTP/1.1\r\nHost: ${url.host}\r\n\r\n`,
    connection: { host: url.hostname, port: Number(url.port), isTLS: false },
  };
};

export const createMockReplaySession = async (): Promise<ReplaySessionHttp> => {
  return await caido.replay.session.create({
    kind: ReplaySessionKind.Http,
    request: instanceRequest("/health"),
  });
};
