import { type ReplayEntryOfKind, type ReplayEntrySDK } from "./replayEntry.js";

import { encodeBlob } from "@/convert/blob.js";
import { mapToReplayWsMessage } from "@/convert/replayWs.js";
import { OtherUserError } from "@/errors/index.js";
import type {
  CreatedReplayWsMessageSubscription,
  FinishedTaskSubscription,
  GraphQLClient,
  ReplayTaskMetaFragment,
  TaskMetaFragment,
  WorkflowTaskMetaFragment,
} from "@/graphql/index.js";
import {
  CancelTaskDocument,
  CreatedReplayWsMessageDocument,
  FinishedTaskDocument,
  ReplayEntryWsStreamDocument,
  ReplayWsStreamMessagesDocument,
  SendReplayWsMessageDocument,
  StopReplayWsTasksDocument,
  TasksDocument,
} from "@/graphql/index.js";
import {
  type ID,
  ReplaySessionKind,
  type ReplayWsMessage,
  ReplayWsMessageDirection,
  ReplayWsMessageFormat,
} from "@/types/index.js";
import type { TaskResult, TaskStatus } from "@/types/task.js";
import {
  filterAsyncIterable,
  mapAsyncIterable,
} from "@/utils/asyncIterable.js";
import { handleGraphQLError } from "@/utils/errors.js";
import { sleep } from "@/utils/misc.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

/**
 * SDK for the generic task system.
 */
export class TaskSDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * List all tasks.
   */
  async list(): Promise<Task[]> {
    const result = await this.graphql.query(TasksDocument);
    return result.tasks.map((task) => new Task(this.graphql, task));
  }

  /**
   * Cancel a task by ID.
   */
  async cancel(id: ID): Promise<void> {
    await this.graphql.mutation(CancelTaskDocument, {
      id: id as string,
    });
  }

  finished(
    filter?: (taskResult: TaskResult) => boolean,
  ): AsyncIterable<TaskResult> {
    const results = mapAsyncIterable((event) => {
      const task = new Task(this.graphql, event.finishedTask.task);
      return {
        task,
        status: event.finishedTask.status as TaskStatus,
        error: event.finishedTask.error
          ? { code: event.finishedTask.error.code }
          : undefined,
      };
    }, this.graphql.subscribe(FinishedTaskDocument));

    if (filter === undefined) {
      return results;
    }
    return filterAsyncIterable(filter, results);
  }
}

/**
 * A task.
 */
export class Task {
  readonly id: ID;
  readonly createdAt: Date;

  protected readonly graphql: GraphQLClient;

  constructor(graphql: GraphQLClient, data: TaskMetaFragment) {
    this.graphql = graphql;
    this.id = data.id;
    this.createdAt = new Date(data.createdAt);
  }

  async cancel(): Promise<void> {
    const result = await this.graphql.mutation(CancelTaskDocument, {
      id: this.id,
    });
    if (isPresent(result.cancelTask.error)) {
      handleGraphQLError(result.cancelTask.error);
    }
  }
}

const RUNNING_CHECK_INTERVAL_MS = 500;

type ReplayTaskOutcome = {
  status: TaskStatus;
  error: string | undefined;
};

type ReplayTaskEnd =
  | { kind: "Finished"; status: TaskStatus }
  | { kind: "Ended" };

type StreamPosition = { streamId?: ID; cursor?: string };

/**
 * A running replay send.
 */
export class ReplayTask<
  K extends ReplaySessionKind = ReplaySessionKind,
> extends Task {
  readonly replayEntryId: ID;

  private readonly taskSdk: TaskSDK;
  private readonly entrySdk: ReplayEntrySDK;
  private readonly kind: K;
  private result: Promise<ReplayEntryOfKind<K>> | undefined;
  private outcome: ReplayTaskOutcome | undefined;

  constructor(
    graphql: GraphQLClient,
    data: ReplayTaskMetaFragment,
    taskSdk: TaskSDK,
    entrySdk: ReplayEntrySDK,
    kind: K,
  ) {
    super(graphql, data);
    this.replayEntryId = data.replayEntry.id;
    this.taskSdk = taskSdk;
    this.entrySdk = entrySdk;
    this.kind = kind;
  }

  /**
   * How the task ended. Undefined until `wait()` resolves.
   */
  get status(): TaskStatus | undefined {
    return this.outcome?.status;
  }

  /**
   * Why the send failed, from its entry. Undefined until `wait()` resolves.
   */
  get error(): string | undefined {
    return this.outcome?.error;
  }

  /**
   * Wait for the task to finish and return its entry.
   */
  wait(): Promise<ReplayEntryOfKind<K>> {
    this.result ??= this.waitForEntry();
    return this.result;
  }

  protected async isRunning(): Promise<boolean> {
    const tasks = await this.taskSdk.list();
    return tasks.some((task) => task.id === this.id);
  }

  private async waitForEntry(): Promise<ReplayEntryOfKind<K>> {
    const finished = this.graphql
      .subscribe(FinishedTaskDocument)
      [Symbol.asyncIterator]();
    const end = await this.waitForEnd(finished).finally(() =>
      finished.return?.(),
    );

    const entry = await this.entrySdk.get(this.replayEntryId, this.kind);
    if (isAbsent(entry)) {
      throw new OtherUserError("INTERNAL", "Replay entry not found");
    }
    this.outcome = {
      status: end.kind === "Finished" ? end.status : toTaskStatus(entry),
      error: entry.error,
    };
    return entry;
  }

  // A patch until Caido can subscribe to one task and report how a finished
  // task ended: the finished event is missed when the task ends before Caido
  // registers the subscription, so the running tasks are checked too.
  private async waitForEnd(
    finished: AsyncIterator<FinishedTaskSubscription>,
  ): Promise<ReplayTaskEnd> {
    let next = finished.next();
    while (await this.isRunning()) {
      const event = await Promise.race([
        next,
        sleep(RUNNING_CHECK_INTERVAL_MS).then(() => undefined),
      ]);
      if (isAbsent(event)) {
        continue;
      }
      if (event.done === true) {
        throw new OtherUserError(
          "INTERNAL",
          "Replay task subscription ended without finished event",
        );
      }
      const { task, status } = event.value.finishedTask;
      if (task.id === this.id) {
        return { kind: "Finished", status };
      }
      next = finished.next();
    }
    return { kind: "Ended" };
  }
}

/**
 * An open replay WebSocket. Close it with `close()` when done.
 */
export class ReplayWsTask extends ReplayTask<typeof ReplaySessionKind.Ws> {
  constructor(
    graphql: GraphQLClient,
    data: ReplayTaskMetaFragment,
    taskSdk: TaskSDK,
    entrySdk: ReplayEntrySDK,
  ) {
    super(graphql, data, taskSdk, entrySdk, ReplaySessionKind.Ws);
  }

  /**
   * Send a message to the server. A string is sent as text, bytes as binary.
   */
  async sendMessage(data: string | Uint8Array): Promise<ReplayWsMessage> {
    const isText = typeof data === "string";
    const result = await this.graphql.mutation(SendReplayWsMessageDocument, {
      task: this.id,
      input: {
        ws: {
          data: encodeBlob(isText ? new TextEncoder().encode(data) : data),
          direction: ReplayWsMessageDirection.ToServer,
          format: isText
            ? ReplayWsMessageFormat.Text
            : ReplayWsMessageFormat.Binary,
        },
      },
    });
    const payload = result.sendReplayTaskMessage;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    const message = isPresent(payload.message)
      ? mapToReplayWsMessage(payload.message)
      : undefined;
    if (isAbsent(message)) {
      throw new OtherUserError(
        "INTERNAL",
        "sendReplayTaskMessage returned no message",
      );
    }
    return message;
  }

  /**
   * Text and binary messages of the WebSocket, oldest first, including the
   * ones sent before the call. Ends once the WebSocket is closed.
   * @example
   * for await (const message of ws.messages()) {
   *   console.log(message.direction, message.raw);
   * }
   */
  async *messages(): AsyncIterable<ReplayWsMessage> {
    const created = this.graphql
      .subscribe(CreatedReplayWsMessageDocument)
      [Symbol.asyncIterator]();
    const position: StreamPosition = {};
    try {
      let next = created.next();
      let closed = false;
      for (;;) {
        yield* this.readMessagesAfter(position);
        if (closed) {
          return;
        }

        // Read again on a message of this stream, or after a short wait to
        // notice a closed WebSocket.
        for (;;) {
          const event = await Promise.race([
            next,
            sleep(RUNNING_CHECK_INTERVAL_MS).then(() => undefined),
          ]);
          if (isAbsent(event)) {
            closed = !(await this.isRunning());
            break;
          }
          if (event.done === true) {
            throw new OtherUserError(
              "INTERNAL",
              "Replay WebSocket subscription ended",
            );
          }
          next = created.next();
          const eventStreamId =
            event.value.createdStreamWsMessage.messageEdge.node.stream.id;
          if (
            isAbsent(position.streamId) ||
            eventStreamId === position.streamId
          ) {
            break;
          }
        }
      }
    } finally {
      await created.return?.();
    }
  }

  // Caido creates the stream with the first message, so its ID is looked up
  // until it exists.
  private async *readMessagesAfter(
    position: StreamPosition,
  ): AsyncIterable<ReplayWsMessage> {
    position.streamId ??= await this.getStreamId();
    if (isAbsent(position.streamId)) {
      return;
    }
    for (;;) {
      const result = await this.graphql.query(ReplayWsStreamMessagesDocument, {
        streamId: position.streamId,
        after: position.cursor,
      });
      for (const edge of result.streamWsMessages.edges) {
        position.cursor = edge.cursor;
        const message = mapToReplayWsMessage(edge.node);
        if (isPresent(message)) {
          yield message;
        }
      }
      if (!result.streamWsMessages.pageInfo.hasNextPage) {
        return;
      }
    }
  }

  private async getStreamId(): Promise<ID | undefined> {
    const result = await this.graphql.query(ReplayEntryWsStreamDocument, {
      id: this.replayEntryId,
    });
    const entry = result.replayEntry;
    return entry?.__typename === "ReplayEntryWs" ? entry.stream?.id : undefined;
  }

  /**
   * Close the WebSocket. Does nothing if it is already closed.
   */
  async close(): Promise<void> {
    const result = await this.graphql.mutation(StopReplayWsTasksDocument, {
      taskIds: [this.id],
    });
    const error = result.stopReplayWsTasks.error;
    if (isPresent(error) && error.__typename !== "UnknownIdUserError") {
      handleGraphQLError(error);
    }
  }
}

const toTaskStatus = (
  entry: ReplayEntryOfKind<ReplaySessionKind>,
): TaskStatus => {
  if (isPresent(entry.error)) {
    return "ERROR";
  }
  switch (entry.kind) {
    case ReplaySessionKind.Http:
      return isPresent(entry.response) ? "DONE" : "CANCELLED";
    case ReplaySessionKind.Pipeline:
      return entry.httpEntries.some((http) => isPresent(http.response))
        ? "DONE"
        : "CANCELLED";
    case ReplaySessionKind.Ws:
      return "DONE";
  }
};

export class WorkflowTask extends Task {
  readonly workflowId: ID;

  constructor(graphql: GraphQLClient, data: WorkflowTaskMetaFragment) {
    super(graphql, data);
    this.workflowId = data.workflow.id;
  }
}
