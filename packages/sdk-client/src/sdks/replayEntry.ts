import { mapToReplayWsMessage } from "@/convert/replayWs.js";
import { NotFoundUserError } from "@/errors/index.js";
import {
  type GraphQLClient,
  ReplayEntryDocument,
  type ReplayEntryFullFragment,
  type ReplayEntryHttpFullFragment,
  type ReplayEntryPipelineFullFragment,
  type ReplayEntryWsFullFragment,
  ReplayEntryWsMessagesDocument,
} from "@/graphql/index.js";
import { decodeBlob } from "@/transport/latest/convert/blob.js";
import { mapToConnectionInfo } from "@/transport/latest/convert/network.js";
import { mapToReplayPlaceholder } from "@/transport/latest/convert/replayPlaceholder.js";
import {
  mapToRequest,
  mapToResponse,
} from "@/transport/latest/convert/request.js";
import {
  type AnyReplayEntry,
  type ConnectionInfo,
  type ID,
  type ReplayPlaceholder,
  ReplaySessionKind,
  type ReplayWsMessage,
  type Request,
  type Response,
  TransportVersion,
  versioned,
  type VersionedOf,
} from "@/types/index.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

type ReplayEntryVersionedFragment = VersionedOf<{
  [TransportVersion.V0_59_1]: ReplayEntryFullFragment;
}>;

export type ReplayEntryOfKind<K extends ReplaySessionKind> = Extract<
  AnyReplayEntry,
  { kind: K }
>;

/**
 * SDK for replay entries.
 */
export class ReplayEntrySDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * Get a replay entry by ID.
   * @returns The entry, or undefined if it does not exist or is of another kind.
   */
  async get(
    id: ID,
    kind: typeof ReplaySessionKind.Http,
  ): Promise<ReplayEntryHttp | undefined>;
  async get(
    id: ID,
    kind: typeof ReplaySessionKind.Ws,
  ): Promise<ReplayEntryWs | undefined>;
  async get(
    id: ID,
    kind: typeof ReplaySessionKind.Pipeline,
  ): Promise<ReplayEntryPipeline | undefined>;
  async get(
    id: ID,
    kind: ReplaySessionKind,
  ): Promise<AnyReplayEntry | undefined>;
  async get(
    id: ID,
    kind: ReplaySessionKind,
  ): Promise<AnyReplayEntry | undefined> {
    const result = await this.graphql.query(ReplayEntryDocument, {
      id: id as string,
      sessionKind: kind,
      includeReplayRaw: true,
      includeRequestRaw: true,
      includeResponseRaw: true,
    });
    if (isAbsent(result.replayEntry)) {
      return undefined;
    }
    return toReplayEntry(
      this.graphql,
      versioned(TransportVersion.V0_59_1, result.replayEntry),
    );
  }
}

export const toReplayEntry = (
  graphql: GraphQLClient,
  fragment: ReplayEntryVersionedFragment,
): AnyReplayEntry => {
  switch (fragment.version) {
    case TransportVersion.V0_59_1: {
      const data = fragment.data;
      switch (data.__typename) {
        case "ReplayEntryHttp":
          return new ReplayEntryHttp(versioned(fragment.version, data));
        case "ReplayEntryWs":
          return new ReplayEntryWs(graphql, versioned(fragment.version, data));
        case "ReplayEntryHttpPipeline":
          return new ReplayEntryPipeline(versioned(fragment.version, data));
      }
    }
  }
};

/**
 * Replay entry of an HTTP session: the request that was sent and its response.
 */
export class ReplayEntryHttp {
  readonly kind: typeof ReplaySessionKind.Http = ReplaySessionKind.Http;
  readonly id: ID;
  readonly sessionId: ID;
  readonly createdAt: Date;
  readonly connection: ConnectionInfo;
  /** The request as written, before placeholders are replaced */
  readonly raw: Uint8Array | undefined;
  readonly placeholders: ReplayPlaceholder[];
  /** The request as sent */
  readonly request: Request | undefined;
  readonly response: Response | undefined;
  readonly error: string | undefined;

  constructor(
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryHttpFullFragment;
    }>,
  ) {
    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const data = fragment.data;
        this.id = data.id;
        this.sessionId = data.session.id;
        this.createdAt = new Date(data.createdAt);
        this.connection = mapToConnectionInfo(data.connection);
        this.raw = decodeBlob(data.raw);
        this.placeholders = data.settings.placeholders.map(
          mapToReplayPlaceholder,
        );
        this.request = isPresent(data.request)
          ? mapToRequest(data.request)
          : undefined;
        this.response = isPresent(data.request?.response)
          ? mapToResponse(data.request.response)
          : undefined;
        this.error = data.error ?? undefined;
        break;
      }
    }
  }
}

/**
 * Replay entry of a WebSocket session.
 */
export class ReplayEntryWs {
  readonly kind: typeof ReplaySessionKind.Ws = ReplaySessionKind.Ws;
  readonly id: ID;
  readonly sessionId: ID;
  readonly createdAt: Date;
  /** The upgrade request that opened the WebSocket */
  readonly http: ReplayEntryHttp;
  readonly error: string | undefined;

  private readonly graphql: GraphQLClient;

  constructor(
    graphql: GraphQLClient,
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryWsFullFragment;
    }>,
  ) {
    this.graphql = graphql;
    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const data = fragment.data;
        this.id = data.id;
        this.sessionId = data.session.id;
        this.createdAt = new Date(data.createdAt);
        this.http = new ReplayEntryHttp(versioned(fragment.version, data.http));
        this.error = data.error ?? undefined;
        break;
      }
    }
  }

  /**
   * Text and binary messages of the WebSocket, oldest first.
   */
  async messages(): Promise<ReplayWsMessage[]> {
    const result = await this.graphql.query(ReplayEntryWsMessagesDocument, {
      id: this.id,
    });
    const entry = result.replayEntry;
    if (entry?.__typename !== "ReplayEntryWs") {
      throw new NotFoundUserError();
    }
    return entry.messages.flatMap((node) => {
      const message = mapToReplayWsMessage(node);
      return isPresent(message) ? [message] : [];
    });
  }
}

/**
 * Replay entry of a pipeline session: its HTTP entries in pipeline order.
 */
export class ReplayEntryPipeline {
  readonly kind: typeof ReplaySessionKind.Pipeline = ReplaySessionKind.Pipeline;
  readonly id: ID;
  readonly sessionId: ID;
  readonly createdAt: Date;
  readonly httpEntries: ReplayEntryHttp[];
  readonly error: string | undefined;

  constructor(
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryPipelineFullFragment;
    }>,
  ) {
    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const data = fragment.data;
        this.id = data.id;
        this.sessionId = data.session.id;
        this.createdAt = new Date(data.createdAt);
        this.httpEntries = data.httpEntries.map(
          (entry) => new ReplayEntryHttp(versioned(fragment.version, entry)),
        );
        this.error = data.error ?? undefined;
        break;
      }
    }
  }
}

export const isEntryOfKind = <K extends ReplaySessionKind>(
  entry: AnyReplayEntry,
  kind: K,
): entry is ReplayEntryOfKind<K> => entry.kind === kind;
