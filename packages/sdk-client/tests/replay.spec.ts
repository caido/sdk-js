import { describe, expect, it } from "vitest";

import { bytes, createMockReplaySession, instanceRequest } from "./utils.js";

import {
  ReplayEntryHttpDraftDocument,
  UpdateReplayEntryDraftDocument,
  UpdateReplaySessionSettingsDocument,
} from "@/graphql/index.js";
import { encodeBlob } from "@/convert/blob.js";
import { ReplaySessionKind } from "@/types/index.js";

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
    });

    await expect(caido.replay.session.get(http.id)).resolves.toMatchObject({
      kind: ReplaySessionKind.Http,
    });
    await expect(caido.replay.session.get(ws.id)).resolves.toMatchObject({
      kind: ReplaySessionKind.Ws,
    });
    await expect(
      caido.replay.session.get(pipeline.id),
    ).resolves.toMatchObject({ kind: ReplaySessionKind.Pipeline });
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
