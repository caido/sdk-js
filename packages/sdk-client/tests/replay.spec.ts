import { describe, expect, it } from "vitest";

import {
  bytes,
  createMockReplaySession,
  instanceRequest,
  openEchoWs,
} from "./utils.js";

import {
  PipelineStrategy,
  ReplaySessionKind,
  type ReplayWsMessage,
  ReplayWsMessageDirection,
} from "@/types/index.js";

const collect = async <T>(iterable: AsyncIterable<T>): Promise<T[]> => {
  const items: T[] = [];
  for await (const item of iterable) {
    items.push(item);
  }
  return items;
};

describe("Replay", () => {
  it("should send a request and return its response", async () => {
    const session = await createMockReplaySession();

    const entry = await session.send(instanceRequest("/health?source=sdk"));

    expect(entry.request?.path).toBe("/health");
    expect(entry.request?.query).toBe("source=sdk");
    expect(entry.response?.statusCode).toBe(200);
    await expect(
      caido.replay.entry.get(entry.id, ReplaySessionKind.Http),
    ).resolves.toMatchObject({ id: entry.id });
    await expect(
      caido.replay.entry.get(entry.id, ReplaySessionKind.Ws),
    ).resolves.toBeUndefined();
  });

  it("should create a session of each kind", async () => {
    const http = await caido.replay.session.create({
      kind: ReplaySessionKind.Http,
      request: instanceRequest("/health"),
    });
    const ws = await caido.replay.session.create({
      kind: ReplaySessionKind.Ws,
      request: instanceRequest("/health"),
    });
    const pipeline = await caido.replay.session.create({
      kind: ReplaySessionKind.Pipeline,
      requests: [instanceRequest("/health")],
    });

    await expect(caido.replay.session.get(http.id)).resolves.toMatchObject({
      kind: ReplaySessionKind.Http,
    });
    await expect(caido.replay.session.get(ws.id)).resolves.toMatchObject({
      kind: ReplaySessionKind.Ws,
    });
    await expect(caido.replay.session.get(pipeline.id)).resolves.toMatchObject({
      kind: ReplaySessionKind.Pipeline,
      settings: {
        strategy: { kind: PipelineStrategy.Sequential, abortOnFailure: false },
      },
    });
  });

  it("should send pipeline requests in order", async () => {
    const session = await caido.replay.session.create({
      kind: ReplaySessionKind.Pipeline,
      requests: [instanceRequest("/health?source=create")],
    });

    const entry = await session.send([
      instanceRequest("/health?source=first"),
      instanceRequest("/health?source=second"),
    ]);

    expect(entry.httpEntries.map((http) => http.request?.query)).toEqual([
      "source=first",
      "source=second",
    ]);
    expect(entry.httpEntries.map((http) => http.response?.statusCode)).toEqual([
      200, 200,
    ]);
  });

  it("should exchange messages over a WebSocket", async () => {
    const ws = await openEchoWs();
    await ws.sendMessage("hello");
    let reply: ReplayWsMessage | undefined;
    for await (const message of ws.messages()) {
      if (message.direction === ReplayWsMessageDirection.ToClient) {
        reply = message;
        break;
      }
    }
    await ws.close();
    const entry = await ws.wait();

    expect(reply).toMatchObject({ raw: bytes("hello") });
    await expect(entry.messages()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          direction: ReplayWsMessageDirection.ToServer,
          raw: bytes("hello"),
        }),
        expect.objectContaining({
          direction: ReplayWsMessageDirection.ToClient,
          raw: bytes("hello"),
        }),
      ]),
    );
  });

  it("should end WebSocket messages once the WebSocket closes", async () => {
    const ws = await openEchoWs();
    const collected = collect(ws.messages());

    await ws.sendMessage("héllo 😀");
    await ws.close();

    await expect(collected).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          direction: ReplayWsMessageDirection.ToServer,
          raw: bytes("héllo 😀"),
        }),
      ]),
    );
  });

  it("should only yield the messages of its own WebSocket", async () => {
    const first = await openEchoWs();
    const second = await openEchoWs();
    const collected = collect(first.messages());

    await first.sendMessage("first");
    await second.sendMessage("second");
    await second.close();
    await first.close();

    const raws = (await collected).map((message) => message.raw);
    expect(raws).toContainEqual(bytes("first"));
    expect(raws).not.toContainEqual(bytes("second"));
  });

  it("should send a request given as bytes larger than 150 KB", async () => {
    const session = await createMockReplaySession();
    const { connection } = instanceRequest("/health");
    const body = "a".repeat(500_000);
    const raw = [
      "POST /health HTTP/1.1",
      `Host: ${connection.host}:${connection.port}`,
      `Content-Length: ${body.length}`,
      "",
      body,
    ].join("\r\n");

    const entry = await session.send({ raw: bytes(raw), connection });

    expect(entry.request?.path).toBe("/health");
  });

  it("should send with the deprecated replay.send", async () => {
    const session = await createMockReplaySession();

    const result = await caido.replay.send(session.id, {
      raw: "GET / HTTP/1.1\r\nHost: httpforever.com\r\n\r\n",
      connection: {
        host: "httpforever.com",
        port: 80,
        isTLS: false,
      },
    });
    expect(result.entry.request!.host).toBe("httpforever.com");
    expect(result.entry.request!.port).toBe(80);
    expect(result.entry.response!.statusCode).toBe(200);
    expect(result.entry.response!.raw).toContainBytes(
      bytes("A reliably insecure connection"),
    );
  });
});
