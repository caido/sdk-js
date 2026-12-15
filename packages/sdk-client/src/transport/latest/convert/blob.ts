import { fromByteArray, toByteArray } from "base64-js";

import { isPresent } from "@/utils/optional.js";

export const decodeBlob = (raw: string | undefined): Uint8Array | undefined => {
  if (!isPresent(raw)) {
    return undefined;
  }
  return toByteArray(raw);
};

export const encodeBlob = (data: string | Uint8Array): string => {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  return fromByteArray(bytes);
};
