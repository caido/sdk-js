import { ReplayCollectionSDK } from "./replayCollection.js";
import { ReplayEntrySDK } from "./replayEntry.js";
import { ReplaySessionSDK } from "./replaySession.js";
import { ReplayTask, TaskSDK } from "./task.js";

import { encodeBlob } from "@/convert/blob.js";
import { NotFoundUserError, OtherUserError } from "@/errors/index.js";
import type { GraphQLClient } from "@/graphql/index.js";
import {
  ReplaySessionDocument,
  StartReplayTaskDocument,
  UpdateReplayEntryDraftDocument,
  UpdateReplaySessionSettingsDocument,
} from "@/graphql/index.js";
import {
  type ID,
  type ReplaySendOptions,
  type ReplaySendResult,
  TransportVersion,
} from "@/types/index.js";
import { bufferAsyncIterable } from "@/utils/asyncIterable.js";
import { handleGraphQLError } from "@/utils/errors.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

/**
 * Top-level Replay SDK: sessions, collections, and send().
 * send(sessionId, options) starts a replay task and resolves when the task finishes.
 */
export class ReplaySDK {
  readonly sessions: ReplaySessionSDK;
  readonly collections: ReplayCollectionSDK;
  readonly entries: ReplayEntrySDK;

  private readonly tasks: TaskSDK;

  constructor(private readonly graphql: GraphQLClient) {
    this.entries = new ReplayEntrySDK(graphql);
    this.sessions = new ReplaySessionSDK(graphql, this.entries);
    this.collections = new ReplayCollectionSDK(graphql);
    this.tasks = new TaskSDK(graphql);
  }

  /**
   * Send a request on via replay.
   */
  async send(
    sessionId: ID,
    options: ReplaySendOptions,
  ): Promise<ReplaySendResult> {
    const settings = options.settings ?? {};

    // Find the Entry on which we should update the draft.
    // This API is kinda garbage, but we will improve it in v0.58.0
    const sessionResult = await this.graphql.query(ReplaySessionDocument, {
      id: sessionId as string,
    });
    const session = sessionResult.replaySession;
    if (isAbsent(session)) {
      throw new NotFoundUserError();
    }
    if (session.__typename !== "ReplaySessionHttp") {
      throw new OtherUserError("INTERNAL", "SDK only supports HTTP sessions");
    }
    let targetEntryId = session.activeEntry?.id;
    if (isAbsent(targetEntryId)) {
      const entries = session.entries;
      if (entries.edges.length === 0) {
        throw new OtherUserError("INTERNAL", "Replay session has no entries");
      }
      targetEntryId = entries.edges[entries.edges.length - 1]?.node.id;
    }
    if (isAbsent(targetEntryId)) {
      throw new OtherUserError(
        "INTERNAL",
        "Replay session has no active entry",
      );
    }

    // Update the draft on the target Entry
    await this.graphql.mutation(UpdateReplayEntryDraftDocument, {
      id: targetEntryId,
      input: {
        http: {
          connection: {
            host: options.connection.host,
            port: options.connection.port,
            isTLS: options.connection.isTLS,
            SNI: options.connection.SNI,
          },
          editorState: encodeBlob(options.raw),
          raw: encodeBlob(options.raw),
          settings: {
            placeholders:
              settings.placeholders?.map((placeholder) => ({
                inputRange: placeholder.inputRange,
                outputRange: placeholder.outputRange,
                preprocessors: placeholder.preprocessors ?? [],
              })) ?? [],
          },
        },
      },
    });

    // Update the session settings if needed
    if (
      (settings.connectionClose !== undefined &&
        settings.connectionClose !== session.settings?.connectionClose) ||
      (settings.updateContentLength !== undefined &&
        settings.updateContentLength !== session.settings?.updateContentLength)
    ) {
      await this.graphql.mutation(UpdateReplaySessionSettingsDocument, {
        id: sessionId as string,
        input: {
          http: {
            connectionClose:
              settings.connectionClose ??
              session.settings?.connectionClose ??
              false,
            updateContentLength:
              settings.updateContentLength ??
              session.settings?.updateContentLength ??
              true,
          },
        },
      });
    }

    return this.waitForReplayTask(async () => {
      const result = await this.graphql.mutation(StartReplayTaskDocument, {
        sessionId: sessionId as string,
      });

      const payload = result.startReplayTask;
      if (isPresent(payload.error)) {
        handleGraphQLError(payload.error);
      }
      return new ReplayTask(this.graphql, payload.task!);
    });
  }

  /**
   * Open the finished-task subscription before running `start`, then resolve
   * when the started task finishes.
   */
  private async waitForReplayTask(
    start: () => Promise<ReplayTask>,
  ): Promise<ReplaySendResult> {
    const finished = bufferAsyncIterable(this.tasks.finished());
    const task = await start();

    for await (const result of finished) {
      if (result.task.id !== task.id) {
        continue;
      }

      const entry = await this.entries.get(task.replayEntryId);
      if (isAbsent(entry)) {
        throw new OtherUserError("INTERNAL", "Replay entry not found");
      }

      return {
        entry,
        status: result.status,
        error: result.error,
      };
    }

    throw new OtherUserError(
      "INTERNAL",
      "Replay task subscription ended without finished event",
    );
  }
}
