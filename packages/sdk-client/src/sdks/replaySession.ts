import {
  isEntryOfKind,
  type ReplayEntryHttp,
  type ReplayEntryOfKind,
  type ReplayEntryPipeline,
  type ReplayEntrySDK,
  toReplayEntry,
} from "./replayEntry.js";
import { ReplayTask, ReplayWsTask, type TaskSDK } from "./task.js";

import { encodeBlob } from "@/convert/blob.js";
import { mapToPageInfo } from "@/convert/connection.js";
import {
  mapToPipelineStrategy,
  toPipelineStrategyInput,
} from "@/convert/replayPipeline.js";
import { toReplayPlaceholderInput } from "@/convert/replayPlaceholder.js";
import {
  InvalidInputError,
  NotFoundUserError,
  OtherUserError,
} from "@/errors/index.js";
import {
  CreateReplayPipelineSessionDocument,
  CreateReplaySessionDocument,
  DeleteReplaySessionsDocument,
  type GraphQLClient,
  MoveReplaySessionDocument,
  RenameReplaySessionDocument,
  ReplayEntryHttpPipelineDraftHttpEntryOperationKind,
  ReplaySessionDocument,
  ReplaySessionEntriesDocument,
  type ReplaySessionHttpMetaFragment,
  type ReplaySessionMetaFragment,
  type ReplaySessionPipelineMetaFragment,
  ReplaySessionsDocument,
  type ReplaySessionWsMetaFragment,
  type ReplayTaskMetaFragment,
  type RequestSourceInput,
  SetActiveReplaySessionEntryDocument,
  StartReplayTaskDocument,
  UpdateReplayEntryDraftDocument,
  UpdateReplayPipelineDraftRequestsDocument,
  UpdateReplaySessionSettingsDocument,
} from "@/graphql/index.js";
import {
  type AnyReplayEntry,
  type AnyReplaySession,
  type ConnectionQueryResult,
  type CreateReplaySessionHttpOptions,
  type CreateReplaySessionOptions,
  type CreateReplaySessionPipelineOptions,
  type CreateReplaySessionWsOptions,
  type ID,
  PipelineStrategy,
  type PipelineStrategyOptions,
  type ReplayHttpRequestInput,
  type ReplayHttpSendOptions,
  type ReplayRequestSource,
  type ReplaySessionHttpSettings,
  ReplaySessionKind,
  type ReplaySessionPipelineSettings,
  TransportVersion,
  versioned,
  type VersionedOf,
} from "@/types/index.js";
import { handleGraphQLError } from "@/utils/errors.js";
import { ListBuilder, type ListBuilderVars } from "@/utils/list.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

type ReplaySessionVersionedFragment = VersionedOf<{
  [TransportVersion.V0_59_1]: ReplaySessionMetaFragment;
}>;

const DEFAULT_PIPELINE_STRATEGY: PipelineStrategyOptions = {
  kind: PipelineStrategy.Sequential,
  abortOnFailure: false,
};

type ReplaySessionFields = {
  id: string;
  name: string;
  collection: { id: string };
  activeEntry?: { id: string } | null;
};

// Caido sends with these values while a session has never saved its settings.
const DEFAULT_HTTP_SETTINGS: ReplaySessionHttpSettings = {
  connectionClose: false,
  updateContentLength: true,
  stripHttp2ConnectionHeaders: true,
};

/**
 * List builder for replay sessions.
 */
export class ReplaySessionsListBuilder extends ListBuilder<
  AnyReplaySession,
  never,
  never
> {
  constructor(
    graphql: GraphQLClient,
    private readonly sessionSdk: ReplaySessionSDK,
  ) {
    super(graphql);
  }

  override async query(
    vars: ListBuilderVars<never, never>,
  ): Promise<ConnectionQueryResult<AnyReplaySession>> {
    const result = await this.graphql.query(ReplaySessionsDocument, {
      first: vars.first,
      after: vars.after,
      last: vars.last,
      before: vars.before,
    });
    return {
      pageInfo: mapToPageInfo(result.replaySessions.pageInfo),
      edges: result.replaySessions.edges.map((edge) => ({
        cursor: edge.cursor,
        node: toReplaySession(
          this.graphql,
          this.sessionSdk,
          versioned(TransportVersion.V0_59_1, edge.node),
        ),
      })),
    };
  }
}

/**
 * List builder for the entries of one replay session.
 */
export class ReplaySessionEntriesListBuilder<
  K extends ReplaySessionKind,
> extends ListBuilder<ReplayEntryOfKind<K>, never, never> {
  private includeReplayRaw = true;
  private includeRequestRaw = true;
  private includeResponseRaw = true;

  constructor(
    graphql: GraphQLClient,
    private readonly sessionId: ID,
    private readonly kind: K,
  ) {
    super(graphql);
  }

  includeRaw(
    options?:
      | { replay?: boolean; request?: boolean; response?: boolean }
      | boolean,
  ): this {
    if (typeof options === "boolean") {
      this.includeReplayRaw = options;
      this.includeRequestRaw = options;
      this.includeResponseRaw = options;
    } else {
      this.includeReplayRaw = options?.replay ?? true;
      this.includeRequestRaw = options?.request ?? true;
      this.includeResponseRaw = options?.response ?? true;
    }
    return this;
  }

  override async query(
    vars: ListBuilderVars<never, never>,
  ): Promise<ConnectionQueryResult<ReplayEntryOfKind<K>>> {
    const result = await this.graphql.query(ReplaySessionEntriesDocument, {
      id: this.sessionId,
      after: vars.after,
      before: vars.before,
      first: vars.first,
      last: vars.last,
      includeReplayRaw: this.includeReplayRaw,
      includeRequestRaw: this.includeRequestRaw,
      includeResponseRaw: this.includeResponseRaw,
    });
    const session = result.replaySession;
    if (isAbsent(session)) {
      throw new NotFoundUserError();
    }

    return {
      pageInfo: mapToPageInfo(session.entries.pageInfo),
      edges: session.entries.edges.flatMap((edge) => {
        const entry = toReplayEntry(
          this.graphql,
          versioned(TransportVersion.V0_59_1, edge.node),
        );
        return isEntryOfKind(entry, this.kind)
          ? [{ cursor: edge.cursor, node: entry }]
          : [];
      }),
    };
  }
}

/**
 * SDK for replay sessions.
 */
export class ReplaySessionSDK {
  constructor(
    private readonly graphql: GraphQLClient,
    private readonly entrySdk: ReplayEntrySDK,
    private readonly taskSdk: TaskSDK,
  ) {}

  /**
   * List replay sessions.
   * @example
   * const sessions = await client.replay.session.list().first(50);
   */
  list(): ReplaySessionsListBuilder {
    return new ReplaySessionsListBuilder(this.graphql, this);
  }

  /**
   * Get a replay session by ID.
   * @returns The session, or undefined if it does not exist.
   */
  async get(id: ID): Promise<AnyReplaySession | undefined> {
    const result = await this.graphql.query(ReplaySessionDocument, {
      id: id as string,
    });
    if (isAbsent(result.replaySession)) {
      return undefined;
    }
    return toReplaySession(
      this.graphql,
      this,
      versioned(TransportVersion.V0_59_1, result.replaySession),
    );
  }

  /**
   * Create a replay session.
   * @example
   * const session = await client.replay.session.create({
   *   kind: ReplaySessionKind.Http,
   *   request: { raw, connection: { host: "example.com", port: 443, isTLS: true } },
   * });
   */
  async create(
    options: CreateReplaySessionHttpOptions,
  ): Promise<ReplaySessionHttp>;
  async create(options: CreateReplaySessionWsOptions): Promise<ReplaySessionWs>;
  async create(
    options: CreateReplaySessionPipelineOptions,
  ): Promise<ReplaySessionPipeline>;
  async create(options: CreateReplaySessionOptions): Promise<AnyReplaySession>;
  async create(options: CreateReplaySessionOptions): Promise<AnyReplaySession> {
    switch (options.kind) {
      case ReplaySessionKind.Http:
      case ReplaySessionKind.Ws:
        return this.createSession(options);
      case ReplaySessionKind.Pipeline:
        return this.createPipeline(options);
    }
  }

  private async createSession(
    options: CreateReplaySessionHttpOptions | CreateReplaySessionWsOptions,
  ): Promise<AnyReplaySession> {
    const result = await this.graphql.mutation(CreateReplaySessionDocument, {
      input: {
        kind: options.kind,
        collectionId: options.collectionId as string | undefined,
        requestSource: toRequestSourceInput(options.request),
      },
    });
    if (isPresent(result.createReplaySession.error)) {
      handleGraphQLError(result.createReplaySession.error);
    }
    const session = result.createReplaySession.session;
    if (isAbsent(session)) {
      throw new OtherUserError(
        "INTERNAL",
        "createReplaySession returned no session",
      );
    }
    return toReplaySession(
      this.graphql,
      this,
      versioned(TransportVersion.V0_59_1, session),
    );
  }

  private async createPipeline(
    options: CreateReplaySessionPipelineOptions,
  ): Promise<AnyReplaySession> {
    const result = await this.graphql.mutation(
      CreateReplayPipelineSessionDocument,
      {
        input: {
          collectionId: options.collectionId as string | undefined,
          requestSources: options.requests.map(toRequestSourceInput),
          settings: {
            strategy: toPipelineStrategyInput(
              options.strategy ?? DEFAULT_PIPELINE_STRATEGY,
            ),
            updateContentLength: true,
          },
        },
      },
    );
    const payload = result.createReplayPipelineHttpSession;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    if (isAbsent(payload.session)) {
      throw new OtherUserError(
        "INTERNAL",
        "createReplayPipelineHttpSession returned no session",
      );
    }
    return toReplaySession(
      this.graphql,
      this,
      versioned(TransportVersion.V0_59_1, payload.session),
    );
  }

  /**
   * Delete replay sessions by ID.
   */
  async delete(ids: ID[]): Promise<void> {
    await this.graphql.mutation(DeleteReplaySessionsDocument, { ids });
  }

  /**
   * Move a replay session to another collection.
   */
  async move(id: ID, collectionId: ID): Promise<AnyReplaySession> {
    const result = await this.graphql.mutation(MoveReplaySessionDocument, {
      id: id as string,
      collectionId: collectionId as string,
    });
    const session = result.moveReplaySession.session;
    if (isAbsent(session)) {
      throw new OtherUserError(
        "INTERNAL",
        "moveReplaySession returned no session",
      );
    }
    return toReplaySession(
      this.graphql,
      this,
      versioned(TransportVersion.V0_59_1, session),
    );
  }

  /**
   * Rename a replay session.
   */
  async rename(id: ID, name: string): Promise<AnyReplaySession> {
    const result = await this.graphql.mutation(RenameReplaySessionDocument, {
      id: id as string,
      name,
    });
    const session = result.renameReplaySession.session;
    if (isAbsent(session)) {
      throw new OtherUserError(
        "INTERNAL",
        "renameReplaySession returned no session",
      );
    }
    return toReplaySession(
      this.graphql,
      this,
      versioned(TransportVersion.V0_59_1, session),
    );
  }

  /**
   * Set the entry a replay session shows and sends from.
   */
  async setActiveEntry(id: ID, entryId: ID): Promise<void> {
    await this.graphql.mutation(SetActiveReplaySessionEntryDocument, {
      id,
      entryId,
    });
  }

  /**
   * Start sending an HTTP session. Use `ReplaySessionHttp.start()` instead.
   * @internal
   */
  async _startHttp(
    id: ID,
    request?: ReplayHttpRequestInput,
    options?: ReplayHttpSendOptions,
  ): Promise<ReplayTask<typeof ReplaySessionKind.Http>> {
    const session = await this.getSessionToSend(id, "ReplaySessionHttp");
    const entryId = getEntryToSend(session);

    // startReplayTask only sends the draft, so the request goes through it.
    if (isPresent(request)) {
      await this.updateHttpDraft(entryId, request);
    }
    await this.updateSettings(session, options);

    const task = await this.startTask(id);
    return new ReplayTask(
      this.graphql,
      task,
      this.taskSdk,
      this.entrySdk,
      ReplaySessionKind.Http,
    );
  }

  /**
   * Open the WebSocket of a session. Use `ReplaySessionWs.send()` instead.
   * @internal
   */
  async _startWs(
    id: ID,
    request?: ReplayHttpRequestInput,
  ): Promise<ReplayWsTask> {
    const session = await this.getSessionToSend(id, "ReplaySessionWs");
    const entryId = getEntryToSend(session);

    if (isPresent(request)) {
      await this.updateHttpDraft(await this.getWsHttpEntryId(entryId), request);
    }

    const task = await this.startTask(id);
    return new ReplayWsTask(this.graphql, task, this.taskSdk, this.entrySdk);
  }

  /**
   * Start sending a pipeline session. Use `ReplaySessionPipeline.start()`
   * instead.
   * @internal
   */
  async _startPipeline(
    id: ID,
    requests?: ReplayRequestSource[],
  ): Promise<ReplayTask<typeof ReplaySessionKind.Pipeline>> {
    const session = await this.getSessionToSend(
      id,
      "ReplaySessionHttpPipeline",
    );
    const entryId = getEntryToSend(session);

    if (isPresent(requests)) {
      await this.replacePipelineRequests(entryId, requests);
    }

    const task = await this.startTask(id);
    return new ReplayTask(
      this.graphql,
      task,
      this.taskSdk,
      this.entrySdk,
      ReplaySessionKind.Pipeline,
    );
  }

  private async getSessionToSend<
    T extends ReplaySessionMetaFragment["__typename"],
  >(
    id: ID,
    typename: T,
  ): Promise<Extract<ReplaySessionMetaFragment, { __typename: T }>> {
    const result = await this.graphql.query(ReplaySessionDocument, {
      id: id as string,
    });
    const session = result.replaySession;
    if (isAbsent(session)) {
      throw new NotFoundUserError();
    }
    if (!isSessionOfType(session, typename)) {
      throw new InvalidInputError("The replay session is of another kind");
    }
    return session;
  }

  private async startTask(sessionId: ID): Promise<ReplayTaskMetaFragment> {
    const result = await this.graphql.mutation(StartReplayTaskDocument, {
      sessionId: sessionId as string,
    });
    const payload = result.startReplayTask;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    if (isAbsent(payload.task)) {
      throw new OtherUserError("INTERNAL", "startReplayTask returned no task");
    }
    return payload.task;
  }

  private async getWsHttpEntryId(entryId: ID): Promise<ID> {
    const entry = await this.entrySdk.get(entryId, ReplaySessionKind.Ws);
    if (isAbsent(entry)) {
      throw new NotFoundUserError();
    }
    return entry.http.id;
  }

  // Caido keeps no copy of unsent pipeline changes, so they are replaced.
  private async replacePipelineRequests(
    entryId: ID,
    requests: ReplayRequestSource[],
  ): Promise<void> {
    const entry = await this.entrySdk.get(entryId, ReplaySessionKind.Pipeline);
    if (isAbsent(entry)) {
      throw new NotFoundUserError();
    }
    await this.graphql.mutation(UpdateReplayPipelineDraftRequestsDocument, {
      id: entryId,
      input: {
        operations: [
          ...entry.httpEntries.map((http) => ({
            operation:
              ReplayEntryHttpPipelineDraftHttpEntryOperationKind.Remove,
            httpEntryId: http.id,
          })),
          ...requests.map((request) => ({
            operation: ReplayEntryHttpPipelineDraftHttpEntryOperationKind.Add,
            requestSource: toRequestSourceInput(request),
          })),
        ],
      },
    });
  }

  private async updateHttpDraft(
    entryId: ID,
    request: ReplayHttpRequestInput,
  ): Promise<void> {
    await this.graphql.mutation(UpdateReplayEntryDraftDocument, {
      id: entryId,
      input: {
        http: {
          connection: request.connection,
          raw: encodeBlob(request.raw),
          editorState: encodeBlob(request.raw),
          settings: {
            placeholders: (request.placeholders ?? []).map(
              toReplayPlaceholderInput,
            ),
          },
        },
      },
    });
  }

  private async updateSettings(
    session: ReplaySessionHttpMetaFragment,
    options: ReplayHttpSendOptions | undefined,
  ): Promise<void> {
    const current = session.settings ?? DEFAULT_HTTP_SETTINGS;
    const connectionClose = options?.connectionClose ?? current.connectionClose;
    const updateContentLength =
      options?.updateContentLength ?? current.updateContentLength;
    if (
      connectionClose === current.connectionClose &&
      updateContentLength === current.updateContentLength
    ) {
      return;
    }

    await this.graphql.mutation(UpdateReplaySessionSettingsDocument, {
      id: session.id,
      input: {
        http: {
          connectionClose,
          updateContentLength,
          stripHttp2ConnectionHeaders: current.stripHttp2ConnectionHeaders,
        },
      },
    });
  }
}

/**
 * Fields shared by every kind of replay session.
 */
abstract class ReplaySessionBase {
  readonly id: ID;
  readonly name: string;
  readonly collectionId: ID;
  readonly activeEntryId: ID | undefined;

  constructor(
    protected readonly graphql: GraphQLClient,
    protected readonly sessionSdk: ReplaySessionSDK,
    data: ReplaySessionFields,
  ) {
    this.id = data.id;
    this.name = data.name;
    this.collectionId = data.collection.id;
    this.activeEntryId = data.activeEntry?.id ?? undefined;
  }
}

/**
 * Replay session that sends HTTP requests.
 */
export class ReplaySessionHttp extends ReplaySessionBase {
  readonly kind: typeof ReplaySessionKind.Http = ReplaySessionKind.Http;
  /** Undefined until the session saves its own settings */
  readonly settings: ReplaySessionHttpSettings | undefined;

  constructor(
    graphql: GraphQLClient,
    sessionSdk: ReplaySessionSDK,
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplaySessionHttpMetaFragment;
    }>,
  ) {
    super(graphql, sessionSdk, fragment.data);
    switch (fragment.version) {
      case TransportVersion.V0_59_1:
        this.settings = fragment.data.settings ?? undefined;
        break;
    }
  }

  entries(): ReplaySessionEntriesListBuilder<typeof ReplaySessionKind.Http> {
    return new ReplaySessionEntriesListBuilder(
      this.graphql,
      this.id,
      ReplaySessionKind.Http,
    );
  }

  /**
   * Send a request and wait for its response. Without a request, sends what
   * the session holds, like the Send button in Caido.
   * The request replaces the session draft, and the options are saved to the
   * session settings.
   * @example
   * const entry = await session.send(
   *   { raw, connection: { host: "example.com", port: 443, isTLS: true } },
   *   { updateContentLength: true },
   * );
   */
  async send(
    request?: ReplayHttpRequestInput,
    options?: ReplayHttpSendOptions,
  ): Promise<ReplayEntryHttp> {
    const task = await this.start(request, options);
    return task.wait();
  }

  /**
   * Start sending a request and return without waiting for the response.
   */
  start(
    request?: ReplayHttpRequestInput,
    options?: ReplayHttpSendOptions,
  ): Promise<ReplayTask<typeof ReplaySessionKind.Http>> {
    return this.sessionSdk._startHttp(this.id, request, options);
  }
}

/**
 * Replay session that opens a WebSocket.
 */
export class ReplaySessionWs extends ReplaySessionBase {
  readonly kind: typeof ReplaySessionKind.Ws = ReplaySessionKind.Ws;

  constructor(
    graphql: GraphQLClient,
    sessionSdk: ReplaySessionSDK,
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplaySessionWsMetaFragment;
    }>,
  ) {
    super(graphql, sessionSdk, fragment.data);
  }

  entries(): ReplaySessionEntriesListBuilder<typeof ReplaySessionKind.Ws> {
    return new ReplaySessionEntriesListBuilder(
      this.graphql,
      this.id,
      ReplaySessionKind.Ws,
    );
  }

  /**
   * Open the WebSocket. Without a request, opens it with the upgrade request
   * the session holds. A request replaces the session draft.
   * @example
   * const ws = await session.send();
   * await ws.sendMessage("hello");
   * for await (const message of ws.messages()) {
   *   console.log(message.direction, message.raw);
   * }
   * await ws.close();
   */
  send(request?: ReplayHttpRequestInput): Promise<ReplayWsTask> {
    return this.sessionSdk._startWs(this.id, request);
  }
}

/**
 * Replay session that sends several HTTP requests together.
 */
export class ReplaySessionPipeline extends ReplaySessionBase {
  readonly kind: typeof ReplaySessionKind.Pipeline = ReplaySessionKind.Pipeline;
  /** Undefined until the session saves its own settings */
  readonly settings: ReplaySessionPipelineSettings | undefined;

  constructor(
    graphql: GraphQLClient,
    sessionSdk: ReplaySessionSDK,
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplaySessionPipelineMetaFragment;
    }>,
  ) {
    super(graphql, sessionSdk, fragment.data);
    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const settings = fragment.data.settings;
        this.settings = isPresent(settings)
          ? {
              strategy: mapToPipelineStrategy(settings.strategy),
              updateContentLength: settings.updateContentLength,
              stripHttp2ConnectionHeaders: settings.stripHttp2ConnectionHeaders,
            }
          : undefined;
        break;
      }
    }
  }

  entries(): ReplaySessionEntriesListBuilder<
    typeof ReplaySessionKind.Pipeline
  > {
    return new ReplaySessionEntriesListBuilder(
      this.graphql,
      this.id,
      ReplaySessionKind.Pipeline,
    );
  }

  /**
   * Send requests together and wait for their responses. Without requests,
   * sends the requests the session holds. Unsent changes to the session
   * requests are replaced.
   * @example
   * const entry = await session.send([first, second]);
   * entry.httpEntries.map((http) => http.response?.statusCode);
   */
  async send(requests?: ReplayRequestSource[]): Promise<ReplayEntryPipeline> {
    const task = await this.start(requests);
    return task.wait();
  }

  /**
   * Start sending requests and return without waiting for the responses.
   */
  start(
    requests?: ReplayRequestSource[],
  ): Promise<ReplayTask<typeof ReplaySessionKind.Pipeline>> {
    return this.sessionSdk._startPipeline(this.id, requests);
  }
}

/**
 * Replay session of a kind this version of the SDK does not know.
 */
export class ReplaySessionUnknown extends ReplaySessionBase {
  readonly kind = "UNKNOWN";
  /** Name Caido gives this kind of session */
  readonly typename: string;

  constructor(
    graphql: GraphQLClient,
    sessionSdk: ReplaySessionSDK,
    data: ReplaySessionFields & { __typename: string },
  ) {
    super(graphql, sessionSdk, data);
    this.typename = data.__typename;
  }
}

const toReplaySession = (
  graphql: GraphQLClient,
  sessionSdk: ReplaySessionSDK,
  fragment: ReplaySessionVersionedFragment,
): AnyReplaySession => {
  switch (fragment.version) {
    case TransportVersion.V0_59_1: {
      const data = fragment.data;
      switch (data.__typename) {
        case "ReplaySessionHttp":
          return new ReplaySessionHttp(
            graphql,
            sessionSdk,
            versioned(fragment.version, data),
          );
        case "ReplaySessionWs":
          return new ReplaySessionWs(
            graphql,
            sessionSdk,
            versioned(fragment.version, data),
          );
        case "ReplaySessionHttpPipeline":
          return new ReplaySessionPipeline(
            graphql,
            sessionSdk,
            versioned(fragment.version, data),
          );
        default:
          return new ReplaySessionUnknown(graphql, sessionSdk, data);
      }
    }
  }
};

const isSessionOfType = <T extends ReplaySessionMetaFragment["__typename"]>(
  session: ReplaySessionMetaFragment,
  typename: T,
): session is Extract<ReplaySessionMetaFragment, { __typename: T }> =>
  session.__typename === typename;

const getEntryToSend = (session: ReplaySessionMetaFragment): ID => {
  const entryId =
    session.activeEntry?.id ?? session.entries.edges.at(-1)?.node.id;
  if (isAbsent(entryId)) {
    throw new InvalidInputError("The replay session has no entry to send");
  }
  return entryId;
};

const toRequestSourceInput = (
  source: ReplayRequestSource,
): RequestSourceInput => {
  if ("requestId" in source) {
    return { id: source.requestId };
  }
  return {
    raw: {
      raw: encodeBlob(source.raw),
      connectionInfo: source.connection,
    },
  };
};
