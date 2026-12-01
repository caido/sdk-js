import { OtherUserError } from "@/errors/index.js";
import {
  type GraphQLClient,
  ReplayEntryDocument,
  type ReplayEntryFullFragment,
  type ReplayEntryHttpFullFragment,
} from "@/graphql/index.js";
import { decodeBlob } from "@/transport/latest/convert/blob.js";
import { mapToConnectionInfo } from "@/transport/latest/convert/network.js";
import {
  mapToRequest,
  mapToResponse,
} from "@/transport/latest/convert/request.js";
import {
  type ConnectionInfo,
  type ID,
  type Request,
  type Response,
  TransportVersion,
  versioned,
  type VersionedOf,
} from "@/types/index.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

export type ReplayEntryVersionedFragment = VersionedOf<{
  [TransportVersion.V0_59_1]: ReplayEntryFullFragment;
}>;

/**
 * SDK for replay entries.
 */
export class ReplayEntrySDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * Get a replay entry by ID.
   * @param id - The ID of the replay entry to get.
   * @returns The replay entry, or undefined if it does not exist.
   */
  async get(id: ID): Promise<ReplayEntry | undefined> {
    const includeReplayRaw = true;
    const includeRequestRaw = true;
    const includeResponseRaw = true;

    const result = await this.graphql.query(ReplayEntryDocument, {
      id: id as string,
      sessionKind: "HTTP",
      includeReplayRaw,
      includeRequestRaw,
      includeResponseRaw,
    });
    if (isAbsent(result.replayEntry)) {
      return undefined;
    }
    return new ReplayEntry(
      this.graphql,
      versioned(TransportVersion.V0_59_1, result.replayEntry),
    );
  }
}

/**
 * Replay entry.
 */
export class ReplayEntry {
  readonly id: ID;
  readonly createdAt: Date;
  readonly error: string | undefined;
  readonly raw: Uint8Array | undefined;
  readonly connection: ConnectionInfo;
  readonly request: Request | undefined;
  readonly response: Response | undefined;
  readonly sessionId: ID;
  readonly settings: ReplayEntryHttpFullFragment["settings"];

  private readonly graphql: GraphQLClient;

  constructor(graphql: GraphQLClient, fragment: ReplayEntryVersionedFragment) {
    this.graphql = graphql;

    switch (fragment.version) {
      case TransportVersion.V0_59_1: {
        const data = fragment.data;
        if (data.__typename === "ReplayEntryHttpPipeline") {
          throw new OtherUserError(
            "INTERNAL",
            "Pipeline replay entries are not supported yet",
          );
        }
        const http = "http" in data ? data.http : data;
        this.id = http.id;
        this.createdAt = new Date(http.createdAt);
        this.error = http.error ?? undefined;
        this.raw = decodeBlob(http.raw);
        this.connection = mapToConnectionInfo(http.connection);
        this.request = isPresent(http.request)
          ? mapToRequest(http.request)
          : undefined;
        this.response = isPresent(http.request?.response)
          ? mapToResponse(http.request.response)
          : undefined;
        this.sessionId = data.session.id;
        this.settings = http.settings;
        break;
      }
    }
  }
}
