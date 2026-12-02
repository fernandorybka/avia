/**
 * fetch wrapper for the Neon HTTP driver that retries transient network failures
 * ("TypeError: fetch failed"), which otherwise surface as NeonDbError
 * "Error connecting to database" and fail the whole request.
 *
 * - Errors raised before the request reaches the server (DNS, refused, connect timeout)
 *   are always safe to retry.
 * - Other network errors (e.g. socket reset mid-response) may happen after the server ran
 *   the query, so they are retried only when every statement in the request is a read.
 * - HTTP responses (including 4xx/5xx) are never retried: the server answered.
 */

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 150;

const PRE_CONNECT_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
]);

function errorCode(error: unknown): string | undefined {
  const cause = (error as { cause?: { code?: unknown } } | undefined)?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}

function isNetworkError(error: unknown): boolean {
  // undici throws TypeError("fetch failed") for network-level failures; aborts are not retried.
  return error instanceof TypeError;
}

const READ_ONLY = /^\s*(select|show|explain)\b/i;

function isReadOnlyBody(body: unknown): boolean {
  if (typeof body !== "string") return false;
  try {
    const parsed = JSON.parse(body) as { query?: unknown; queries?: { query?: unknown }[] };
    const queries = parsed.queries ?? [parsed];
    return queries.length > 0 && queries.every((q) => typeof q.query === "string" && READ_ONLY.test(q.query));
  } catch {
    return false;
  }
}

export const retryingFetch: typeof fetch = async (input, init) => {
  const readOnly = isReadOnlyBody(init?.body);

  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (error) {
      const retryable =
        isNetworkError(error) && (readOnly || PRE_CONNECT_CODES.has(errorCode(error) ?? ""));
      if (!retryable || attempt >= MAX_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, BASE_DELAY_MS * 2 ** (attempt - 1)));
    }
  }
};
