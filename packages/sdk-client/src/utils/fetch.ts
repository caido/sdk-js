import { isPresent } from "@/utils/optional.js";

const getBaseHeaders = (input: RequestInfo | URL, init?: RequestInit) => {
  if (isPresent(init?.headers)) {
    return init.headers;
  }
  return input instanceof Request ? input.headers : undefined;
};

export const withUserAgent = (
  fetchFn: typeof globalThis.fetch,
  userAgent: string,
): typeof globalThis.fetch => {
  return (input, init) => {
    const headers = new Headers(getBaseHeaders(input, init));

    if (!headers.has("User-Agent")) {
      headers.set("User-Agent", userAgent);
    }

    return fetchFn(input, { ...init, headers });
  };
};
