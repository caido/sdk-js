import { describe, expect, it } from "vitest";

import { bytes, createMockReplaySession, instanceRequest } from "./utils.js";

import {
  ReplayEntryHttpDraftDocument,
  UpdateReplayEntryDraftDocument,
  UpdateReplaySessionSettingsDocument,
} from "@/graphql/index.js";
import { encodeBlob } from "@/convert/blob.js";
import {
  PipelineStrategy,
  ReplaySessionKind,
  type ReplayWsMessage,
  ReplayWsMessageDirection,
} from "@/types/index.js";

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

  it("should leave the draft and session settings unchanged after a send", async () => {
    const session = await createMockReplaySession();
    const entryId = session.activeEntryId!;
    const draft = instanceRequest("/health?source=draft");
    await caido.graphql.mutation(UpdateReplayEntryDraftDocument, {
      id: entryId,
      input: {
        http: {
          connection: draft.connection,
          raw: encodeBlob(draft.raw),
          editorState: encodeBlob(draft.raw),
          settings: { placeholders: [] },
        },
      },
    });
    const settings = {
      connectionClose: true,
      updateContentLength: true,
      stripHttp2ConnectionHeaders: true,
    };
    await caido.graphql.mutation(UpdateReplaySessionSettingsDocument, {
      id: session.id,
      input: { http: settings },
    });

    await session.send(instanceRequest("/health?source=sdk"), {
      updateContentLength: false,
    });

    const result = await caido.graphql.query(ReplayEntryHttpDraftDocument, {
      id: entryId,
    });
    expect(result.replayEntry).toMatchObject({
      draft: { raw: encodeBlob(draft.raw) },
    });
    const updated = await caido.replay.session.get(session.id);
    expect(updated).toMatchObject({ settings });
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
    const session = await caido.replay.session.create({
      kind: ReplaySessionKind.Ws,
      request: {
        raw: [
          "GET / HTTP/1.1",
          "Host: echo.websocket.org",
          "Upgrade: websocket",
          "Connection: Upgrade",
          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
          "Sec-WebSocket-Version: 13",
          "",
          "",
        ].join("\r\n"),
        connection: { host: "echo.websocket.org", port: 443, isTLS: true },
      },
    });

    const ws = await session.send();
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
