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

type ReplayEntryFields = {
  id: string;
  createdAt: string;
  error?: string | null;
  session: { id: string };
};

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
  async get<K extends ReplaySessionKind>(
    id: ID,
    kind: K,
  ): Promise<ReplayEntryOfKind<K> | undefined> {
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
    const entry = toReplayEntry(
      this.graphql,
      versioned(TransportVersion.V0_59_1, result.replayEntry),
    );
    return isEntryOfKind(entry, kind) ? entry : undefined;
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
        default:
          return new ReplayEntryUnknown(data);
      }
    }
  }
};

export const isEntryOfKind = <K extends ReplaySessionKind>(
  entry: AnyReplayEntry,
  kind: K,
): entry is ReplayEntryOfKind<K> => entry.kind === kind;

/**
 * Fields shared by every kind of replay entry.
 */
abstract class ReplayEntryBase {
  readonly id: ID;
  readonly sessionId: ID;
  readonly createdAt: Date;
  readonly error: string | undefined;

  constructor(data: ReplayEntryFields) {
    this.id = data.id;
    this.sessionId = data.session.id;
    this.createdAt = new Date(data.createdAt);
    this.error = data.error ?? undefined;
  }
}

/**
 * Replay entry of an HTTP session: the request that was sent and its response.
 */
export class ReplayEntryHttp extends ReplayEntryBase {
  readonly kind: typeof ReplaySessionKind.Http = ReplaySessionKind.Http;
  readonly connection: ConnectionInfo;
  /** The request as written, before placeholders are replaced */
  readonly raw: Uint8Array | undefined;
  readonly placeholders: ReplayPlaceholder[];
  /** The request as sent */
  readonly request: Request | undefined;
  readonly response: Response | undefined;

  constructor(
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryHttpFullFragment;
    }>,
  ) {
    super(fragment.data);
    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const data = fragment.data;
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
        break;
      }
    }
  }
}

/**
 * Replay entry of a WebSocket session.
 */
export class ReplayEntryWs extends ReplayEntryBase {
  readonly kind: typeof ReplaySessionKind.Ws = ReplaySessionKind.Ws;
  /** The upgrade request that opened the WebSocket */
  readonly http: ReplayEntryHttp;

  private readonly graphql: GraphQLClient;

  constructor(
    graphql: GraphQLClient,
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryWsFullFragment;
    }>,
  ) {
    super(fragment.data);
    this.graphql = graphql;
    switch (fragment.version) {
      case TransportVersion.V0_59_1:
        this.http = new ReplayEntryHttp(
          versioned(fragment.version, fragment.data.http),
        );
        break;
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
export class ReplayEntryPipeline extends ReplayEntryBase {
  readonly kind: typeof ReplaySessionKind.Pipeline = ReplaySessionKind.Pipeline;
  readonly httpEntries: ReplayEntryHttp[];

  constructor(
    fragment: VersionedOf<{
      [TransportVersion.V0_59_1]: ReplayEntryPipelineFullFragment;
    }>,
  ) {
    super(fragment.data);
    switch (fragment.version) {
      case TransportVersion.V0_59_1:
        this.httpEntries = fragment.data.httpEntries.map(
          (entry) => new ReplayEntryHttp(versioned(fragment.version, entry)),
        );
        break;
    }
  }
}

/**
 * Replay entry of a kind this version of the SDK does not know.
 */
export class ReplayEntryUnknown extends ReplayEntryBase {
  readonly kind = "UNKNOWN";
  /** Name Caido gives this kind of entry */
  readonly typename: string;

  constructor(data: ReplayEntryFields & { __typename: string }) {
    super(data);
    this.typename = data.__typename;
  }
}
