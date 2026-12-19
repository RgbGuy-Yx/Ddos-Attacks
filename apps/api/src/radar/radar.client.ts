import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Range } from "@ddos/shared";
import type { Env } from "../config/env";
import { RADAR_BASE_URL, RADAR_ENDPOINTS, radarQuery, type RadarEndpoint } from "./radar.endpoints";
import { RadarError } from "./radar.errors";

const TIMEOUT_MS = 10_000;
/** Cloudflare can answer a bad token with HTTP 400, identified only by these error codes. */
const AUTH_ERROR_CODES = new Set([6003, 9106, 9109, 10000]);

function hasAuthErrorCode(body: string): boolean {
  try {
    const { errors } = JSON.parse(body) as { errors?: { code: number }[] };
    return errors?.some((error) => AUTH_ERROR_CODES.has(error.code)) ?? false;
  } catch {
    return false;
  }
}

/** Retry-After is either a number of seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isNaN(ms) ? undefined : Math.max(ms, 0);
}

@Injectable()
export class RadarClient {
  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Returns the parsed JSON body. Its shape is validated by the caller. */
  async fetch(endpoint: RadarEndpoint, range: Range): Promise<unknown> {
    const path = RADAR_ENDPOINTS[endpoint];
    const url = new URL(`${RADAR_BASE_URL}${path}`);
    url.search = new URLSearchParams(radarQuery(endpoint, range)).toString();
    const token = this.config.get("CLOUDFLARE_API_TOKEN", { infer: true });

    let response: Response;
    let body: string;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await response.text();
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new RadarError("timeout", `Radar ${path} timed out after ${TIMEOUT_MS} ms`);
      }
      throw new RadarError("network", `Radar ${path} request failed`);
    }

    if (!response.ok) {
      const { status } = response;
      const auth = status === 401 || status === 403 || (status === 400 && hasAuthErrorCode(body));
      const kind = auth ? "auth" : status === 429 ? "rate_limit" : "http";
      throw new RadarError(
        kind,
        `Radar ${path} returned HTTP ${status}`,
        status,
        parseRetryAfter(response.headers.get("retry-after")),
      );
    }

    try {
      return JSON.parse(body) as unknown;
    } catch {
      throw new RadarError("invalid_response", `Radar ${path} returned invalid JSON`);
    }
  }
}
