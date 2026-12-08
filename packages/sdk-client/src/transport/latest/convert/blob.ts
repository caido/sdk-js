import { isPresent } from "@/utils/optional.js";

export const decodeBlob = (raw: string | undefined): Uint8Array | undefined => {
  if (!isPresent(raw)) {
    return undefined;
  }

  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

// Spreading every byte into one call overflows the stack on large inputs.
const BYTES_PER_CHUNK = 0x8000;

export const encodeBlob = (data: string | Uint8Array): string => {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (let start = 0; start < bytes.length; start += BYTES_PER_CHUNK) {
    binary += String.fromCharCode(
      ...bytes.subarray(start, start + BYTES_PER_CHUNK),
    );
  }
  return btoa(binary);
};
