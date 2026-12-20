import type { Range } from "@ddos/shared";

export const RADAR_BASE_URL = "https://api.cloudflare.com/client/v4/radar";

export const RADAR_ENDPOINTS = {
  l3Pairs: "/attacks/layer3/top/attacks",
  l3Origins: "/attacks/layer3/top/locations/origin",
  l3Targets: "/attacks/layer3/top/locations/target",
  l7Pairs: "/attacks/layer7/top/attacks",
  l7Origins: "/attacks/layer7/top/locations/origin",
  l7Targets: "/attacks/layer7/top/locations/target",
  l3Vectors: "/attacks/layer3/summary/VECTOR",
  l3Trend: "/attacks/layer3/timeseries",
  // Radar has no L7 vectors; the mitigation product is the closest breakdown.
  l7Vectors: "/attacks/layer7/summary/MITIGATION_PRODUCT",
  l7Trend: "/attacks/layer7/timeseries",
} as const;

export type RadarEndpoint = keyof typeof RADAR_ENDPOINTS;

/** Radar's dateRange is expressed in days or weeks, so 1h falls back to 1d. */
export const DATE_RANGE: Record<Range, "1d" | "7d"> = { "1h": "1d", "1d": "1d", "7d": "7d" };

export function radarQuery(endpoint: RadarEndpoint, range: Range): Record<string, string> {
  const query: Record<string, string> = { dateRange: DATE_RANGE[range], format: "json" };
  if (endpoint === "l3Trend" || endpoint === "l7Trend") {
    // The trend always covers 24 hours, whatever the snapshot's range.
    query.dateRange = "1d";
    query.aggInterval = "1h";
  } else if (endpoint === "l3Vectors" || endpoint === "l7Vectors") {
    return query;
  } else if (endpoint === "l3Pairs" || endpoint === "l7Pairs") {
    query.limit = "50";
    query.limitPerLocation = "5";
  } else {
    query.limit = "10";
  }
  return query;
}
