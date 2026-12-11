import type { ReplayWsMessageFullFragment } from "@/graphql/index.js";
import { decodeBlob } from "@/transport/latest/convert/blob.js";
import { type ReplayWsMessage, ReplayWsMessageFormat } from "@/types/index.js";
import { isAbsent } from "@/utils/optional.js";

export const mapToReplayWsMessage = (
  node: ReplayWsMessageFullFragment,
): ReplayWsMessage | undefined => {
  const format = mapToReplayWsMessageFormat(node.head.format);
  if (isAbsent(format)) {
    return undefined;
  }
  return {
    id: node.id,
    direction: node.head.direction,
    format,
    raw: decodeBlob(node.head.raw),
    createdAt: new Date(node.head.createdAt),
  };
};

const mapToReplayWsMessageFormat = (
  format: ReplayWsMessageFullFragment["head"]["format"],
): ReplayWsMessageFormat | undefined => {
  switch (format) {
    case "TEXT":
      return ReplayWsMessageFormat.Text;
    case "BINARY":
      return ReplayWsMessageFormat.Binary;
    case "CLOSE":
    case "PING":
    case "PONG":
    default:
      return undefined;
  }
};
