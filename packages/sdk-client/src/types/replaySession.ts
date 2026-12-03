import type { ConnectionInfoInput, ID } from "./index.js";

import type {
  ReplayEntryHttp,
  ReplayEntryPipeline,
  ReplayEntryUnknown,
  ReplayEntryWs,
  ReplaySessionHttp,
  ReplaySessionPipeline,
  ReplaySessionUnknown,
  ReplaySessionWs,
} from "@/sdks/index.js";

/**
 * Kind of replay session.
 * @category Replay
 */
export const ReplaySessionKind = {
  Http: "HTTP",
  Ws: "WS",
  Pipeline: "HTTP_PIPELINE",
} as const;

export type ReplaySessionKind =
  (typeof ReplaySessionKind)[keyof typeof ReplaySessionKind];

/**
 * Replay session of any kind. Narrow it with `kind`.
 * @category Replay
 */
export type AnyReplaySession =
  | ReplaySessionHttp
  | ReplaySessionWs
  | ReplaySessionPipeline
  | ReplaySessionUnknown;

/**
 * Replay entry of any kind. Narrow it with `kind`.
 * @category Replay
 */
export type AnyReplayEntry =
  | ReplayEntryHttp
  | ReplayEntryWs
  | ReplayEntryPipeline
  | ReplayEntryUnknown;

/**
 * Byte range in a raw request, end excluded.
 * @category Replay
 */
export type ReplayRange = {
  start: number;
  end: number;
};

/**
 * Transformation applied to a placeholder value before it is sent.
 * @category Replay
 */
export type ReplayPreprocessor =
  | { kind: "prefix"; value: string }
  | { kind: "suffix"; value: string }
  | { kind: "urlEncode"; nonAscii: boolean; charset?: string }
  | { kind: "workflow"; workflowId: ID }
  | { kind: "environment"; variableName: string };

/**
 * Part of a raw request replaced when it is sent.
 * @category Replay
 */
export type ReplayPlaceholder = {
  inputRange: ReplayRange;
  outputRange: ReplayRange;
  preprocessors?: ReplayPreprocessor[];
};

/**
 * Raw request to send and where to send it.
 * @category Replay
 */
export type ReplayHttpRequestInput = {
  raw: string | Uint8Array;
  connection: ConnectionInfoInput;
  placeholders?: ReplayPlaceholder[];
};

/**
 * Request a session starts from: a raw request, or a request from the HTTP history.
 * @category Replay
 */
export type ReplayRequestSource =
  | { raw: string | Uint8Array; connection: ConnectionInfoInput }
  | { requestId: ID };

/**
 * Settings an HTTP session sends its requests with.
 * @category Replay
 */
export type ReplaySessionHttpSettings = {
  connectionClose: boolean;
  updateContentLength: boolean;
  stripHttp2ConnectionHeaders: boolean;
};

/**
 * Settings used for one send. Fields left out keep the session value.
 * @category Replay
 */
export type ReplayHttpSendOptions = {
  connectionClose?: boolean;
  updateContentLength?: boolean;
};

/**
 * @category Replay
 */
export type CreateReplaySessionHttpOptions = {
  kind: typeof ReplaySessionKind.Http;
  request: ReplayRequestSource;
  collectionId?: ID;
};

/**
 * @category Replay
 */
export type CreateReplaySessionWsOptions = {
  kind: typeof ReplaySessionKind.Ws;
  /** The upgrade request that opens the WebSocket */
  request: ReplayRequestSource;
  collectionId?: ID;
};

/**
 * @category Replay
 */
export type CreateReplaySessionPipelineOptions = {
  kind: typeof ReplaySessionKind.Pipeline;
  collectionId?: ID;
};

/**
 * Options for creating a replay session.
 * @category Replay
 */
export type CreateReplaySessionOptions =
  | CreateReplaySessionHttpOptions
  | CreateReplaySessionWsOptions
  | CreateReplaySessionPipelineOptions;

/**
 * Options for replay.send(): raw request bytes and connection; optional settings.
 * @deprecated Use `ReplayHttpRequestInput` with `ReplaySessionHttp.send()`.
 * @category Replay
 */
export type ReplaySendOptions = {
  raw: string | Uint8Array;
  connection: ConnectionInfoInput;
  settings?: ReplayHttpSendOptions & {
    placeholders?: ReplayPlaceholder[];
  };
};

/**
 * Result of replay.send() after task finishes.
 * @deprecated Use the entry returned by `ReplaySessionHttp.send()`.
 * @category Replay
 */
export type ReplaySendResult = {
  entry: ReplayEntryHttp;
  status: "DONE" | "CANCELLED" | "ERROR";
  error?: { code: string };
};
