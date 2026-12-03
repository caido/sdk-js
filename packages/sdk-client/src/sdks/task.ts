import type { ReplayEntryHttp, ReplayEntrySDK } from "./replayEntry.js";

import { OtherUserError } from "@/errors/index.js";
import type {
  FinishedTaskSubscription,
  GraphQLClient,
  ReplayTaskMetaFragment,
  TaskMetaFragment,
  WorkflowTaskMetaFragment,
} from "@/graphql/index.js";
import {
  CancelTaskDocument,
  FinishedTaskDocument,
  TasksDocument,
} from "@/graphql/index.js";
import { type ID, ReplaySessionKind } from "@/types/index.js";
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

/**
 * A running replay send.
 */
export class ReplayTask extends Task {
  readonly replayEntryId: ID;

  private readonly taskSdk: TaskSDK;
  private readonly entrySdk: ReplayEntrySDK;
  private result: Promise<ReplayEntryHttp> | undefined;
  private outcome: ReplayTaskOutcome | undefined;

  constructor(
    graphql: GraphQLClient,
    data: ReplayTaskMetaFragment,
    taskSdk: TaskSDK,
    entrySdk: ReplayEntrySDK,
  ) {
    super(graphql, data);
    this.replayEntryId = data.replayEntry.id;
    this.taskSdk = taskSdk;
    this.entrySdk = entrySdk;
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
  wait(): Promise<ReplayEntryHttp> {
    this.result ??= this.waitForEntry();
    return this.result;
  }

  private async waitForEntry(): Promise<ReplayEntryHttp> {
    const finished = this.graphql
      .subscribe(FinishedTaskDocument)
      [Symbol.asyncIterator]();
    const end = await this.waitForEnd(finished).finally(() =>
      finished.return?.(),
    );

    const entry = await this.entrySdk.get(
      this.replayEntryId,
      ReplaySessionKind.Http,
    );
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

  private async isRunning(): Promise<boolean> {
    const tasks = await this.taskSdk.list();
    return tasks.some((task) => task.id === this.id);
  }
}

const toTaskStatus = (entry: ReplayEntryHttp): TaskStatus => {
  if (isPresent(entry.error)) {
    return "ERROR";
  }
  return isPresent(entry.response) ? "DONE" : "CANCELLED";
};

export class WorkflowTask extends Task {
  readonly workflowId: ID;

  constructor(graphql: GraphQLClient, data: WorkflowTaskMetaFragment) {
    super(graphql, data);
    this.workflowId = data.workflow.id;
  }
}
