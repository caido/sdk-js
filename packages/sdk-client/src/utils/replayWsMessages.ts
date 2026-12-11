import { mapToReplayWsMessage } from "@/convert/replayWs.js";
import { NotFoundUserError } from "@/errors/index.js";
import type { GraphQLClient } from "@/graphql/index.js";
import {
  CreatedReplayWsMessageDocument,
  ReplayEntryWsStreamDocument,
} from "@/graphql/index.js";
import type { ReplayEntrySDK } from "@/sdks/replayEntry.js";
import {
  type ID,
  ReplaySessionKind,
  type ReplayWsMessage,
} from "@/types/index.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

// Workaround until the two-phase start in Caido 0.62.

// StreamQL has no stream ID field, so the stream is matched after filtering.
const REPLAY_STREAMS_FILTER = { code: 'stream.source.eq:"replay"' };

type Options = {
  graphql: GraphQLClient;
  entrySdk: ReplayEntrySDK;
  replayEntryId: ID;
  wait: () => Promise<unknown>;
};

function* takeUnseen(
  messages: ReplayWsMessage[],
  yielded: Set<ID>,
): Iterable<ReplayWsMessage> {
  for (const message of messages) {
    if (!yielded.has(message.id)) {
      yielded.add(message.id);
      yield message;
    }
  }
}

const getMessages = async (options: Options): Promise<ReplayWsMessage[]> => {
  const entry = await options.entrySdk.get(
    options.replayEntryId,
    ReplaySessionKind.Ws,
  );
  if (isAbsent(entry)) {
    throw new NotFoundUserError();
  }
  return entry.messages();
};

const getStreamId = async (options: Options): Promise<ID | undefined> => {
  const result = await options.graphql.query(ReplayEntryWsStreamDocument, {
    id: options.replayEntryId,
  });
  const entry = result.replayEntry;
  return entry?.__typename === "ReplayEntryWs" ? entry.stream?.id : undefined;
};

export async function* streamReplayWsMessages(
  options: Options,
): AsyncIterable<ReplayWsMessage> {
  const created = options.graphql
    .subscribe(CreatedReplayWsMessageDocument, {
      filter: REPLAY_STREAMS_FILTER,
    })
    [Symbol.asyncIterator]();
  // Settles on any outcome so an early `break` leaves no unhandled rejection.
  const ended = options.wait().then(
    () => undefined,
    () => undefined,
  );
  const yielded = new Set<ID>();
  try {
    // The subscription only starts listening on its first `next()`.
    let next = created.next();
    yield* takeUnseen(await getMessages(options), yielded);

    let streamId: ID | undefined;
    for (;;) {
      const event = await Promise.race([next, ended]);
      if (isAbsent(event) || event.done === true) {
        break;
      }
      next = created.next();

      const node = event.value.createdStreamWsMessage.messageEdge.node;
      streamId ??= await getStreamId(options);
      const message = mapToReplayWsMessage(node);
      if (node.stream.id === streamId && isPresent(message)) {
        yield* takeUnseen([message], yielded);
      }
    }

    await options.wait();
    // Messages stored while the WebSocket was closing can arrive after it
    // ended.
    yield* takeUnseen(await getMessages(options), yielded);
  } finally {
    await created.return?.();
  }
}
