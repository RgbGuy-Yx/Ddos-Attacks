import { RadarError } from "../radar/radar.errors";

export type RetryOptions = {
  /** Epoch ms after which no further attempt is started. */
  deadline: number;
  maxAttempts?: number;
  baseDelayMs?: number;
  signal?: AbortSignal;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
};

export function isRetryable(error: unknown): error is RadarError {
  if (!(error instanceof RadarError)) return false;
  if (error.kind === "network" || error.kind === "timeout" || error.kind === "rate_limit") {
    return true;
  }
  return error.kind === "http" && (error.status ?? 0) >= 500;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Aborted"));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Aborted"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Exponential backoff with jitter (about 1s, 2s, 4s). A 429 Retry-After takes precedence. */
export async function withRetry<T>(run: () => Promise<T>, options: RetryOptions): Promise<T> {
  const {
    deadline,
    maxAttempts = 3,
    baseDelayMs = 1000,
    signal,
    sleep = wait,
    random = Math.random,
    now = Date.now,
  } = options;

  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!isRetryable(error) || attempt >= maxAttempts) throw error;
      const backoff = baseDelayMs * 2 ** (attempt - 1);
      const delay = error.retryAfterMs ?? backoff + random() * backoff * 0.25;
      if (now() + delay >= deadline) throw error;
      await sleep(delay, signal);
    }
  }
}
