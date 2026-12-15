import { createServer, type IncomingHttpHeaders, type Server } from "node:http";

import type { Logger } from "@/logger.js";

type RecordedRequest = {
  path: string | undefined;
  headers: IncomingHttpHeaders;
};

type TestServer = {
  requests: RecordedRequest[];
  upgrade: Promise<IncomingHttpHeaders>;
  url: string;
};

const servers: Server[] = [];

export const silentLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
};

export const startTestServer = async (body: unknown): Promise<TestServer> => {
  const requests: RecordedRequest[] = [];
  const server = createServer((request, response) => {
    requests.push({ path: request.url, headers: request.headers });
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(body));
  });
  const upgrade = new Promise<IncomingHttpHeaders>((resolve) => {
    server.on("upgrade", (request, socket) => {
      resolve(request.headers);
      socket.destroy();
    });
  });
  servers.push(server);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" ? address?.port : undefined;

  return { requests, upgrade, url: `http://127.0.0.1:${port}` };
};

export const stopTestServers = (): void => {
  servers.forEach((server) => {
    server.closeAllConnections();
    server.close();
  });
  servers.length = 0;
};
