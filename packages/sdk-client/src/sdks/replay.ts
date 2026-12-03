import { ReplayCollectionSDK } from "./replayCollection.js";
import { ReplayEntrySDK } from "./replayEntry.js";
import { ReplaySessionSDK } from "./replaySession.js";
import type { TaskSDK } from "./task.js";

import { OtherUserError } from "@/errors/index.js";
import type { GraphQLClient } from "@/graphql/index.js";
import type { ID, ReplaySendOptions, ReplaySendResult } from "@/types/index.js";
import { isAbsent } from "@/utils/optional.js";

/**
 * SDK for replay sessions, their entries and collections.
 */
export class ReplaySDK {
  readonly session: ReplaySessionSDK;
  readonly entry: ReplayEntrySDK;
  readonly collection: ReplayCollectionSDK;

  constructor(graphql: GraphQLClient, taskSdk: TaskSDK) {
    this.entry = new ReplayEntrySDK(graphql);
    this.session = new ReplaySessionSDK(graphql, this.entry, taskSdk);
    this.collection = new ReplayCollectionSDK(graphql);
  }

  /**
   * Send a request from an HTTP replay session and wait for its response.
   * @deprecated Create a session with `client.replay.session.create()` and call
   * `send()` on it.
   */
  async send(
    sessionId: ID,
    options: ReplaySendOptions,
  ): Promise<ReplaySendResult> {
    const task = await this.session._startHttp(
      sessionId,
      {
        raw: options.raw,
        connection: options.connection,
        placeholders: options.settings?.placeholders,
      },
      {
        connectionClose: options.settings?.connectionClose,
        updateContentLength: options.settings?.updateContentLength,
      },
    );
    const entry = await task.wait();
    if (isAbsent(task.status)) {
      throw new OtherUserError("INTERNAL", "Replay task ended without status");
    }
    return { entry, status: task.status };
  }
}
