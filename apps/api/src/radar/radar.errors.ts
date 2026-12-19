export type RadarErrorKind =
  "timeout" | "network" | "auth" | "rate_limit" | "http" | "invalid_response";

export class RadarError extends Error {
  constructor(
    readonly kind: RadarErrorKind,
    message: string,
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "RadarError";
  }
}
