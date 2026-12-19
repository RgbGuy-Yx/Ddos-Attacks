import type { Range } from "@ddos/shared";

export const RADAR_BASE_URL = "https://api.cloudflare.com/client/v4/radar";

export const RADAR_ENDPOINTS = {
  l3Pairs: "/attacks/layer3/top/attacks",
  l3Origins: "/attacks/layer3/top/locations/origin",
  l3Targets: "/attacks/layer3/top/locations/target",
  l7Pairs: "/attacks/layer7/top/attacks",
  l7Origins: "/attacks/layer7/top/locations/origin",
  l7Targets: "/attacks/layer7/top/locations/target",
} as const;

export type RadarEndpoint = keyof typeof RADAR_ENDPOINTS;

/** Radar's dateRange is expressed in days or weeks, so 1h falls back to 1d. */
export const DATE_RANGE: Record<Range, "1d" | "7d"> = { "1h": "1d", "1d": "1d", "7d": "7d" };

export function radarQuery(endpoint: RadarEndpoint, range: Range): Record<string, string> {
  const query: Record<string, string> = { dateRange: DATE_RANGE[range], format: "json" };
  if (endpoint === "l3Pairs" || endpoint === "l7Pairs") {
    query.limit = "50";
    query.limitPerLocation = "5";
  } else {
    query.limit = "10";
  }
  return query;
}
