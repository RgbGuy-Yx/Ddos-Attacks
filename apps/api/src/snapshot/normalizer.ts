import type { AttackPair, LatLng, LocationShare, TrendPoint } from "@ddos/shared";
import { z } from "zod";
import type { GeoService } from "../geo/geo.service";
import { RadarError } from "../radar/radar.errors";

const rowSchema = z.object({
  originCountryAlpha2: z.string().optional(),
  originCountryName: z.string().optional(),
  targetCountryAlpha2: z.string().optional(),
  targetCountryName: z.string().optional(),
  value: z.coerce.number(),
});

const responseSchema = z.object({
  success: z.literal(true),
  result: z.object({
    meta: z.object({ lastUpdated: z.string().optional() }).optional(),
    top_0: z.array(rowSchema),
  }),
});

const summarySchema = z.object({
  success: z.literal(true),
  result: z.object({ summary_0: z.record(z.string(), z.coerce.number()) }),
});

const seriesSchema = z.object({
  success: z.literal(true),
  result: z.object({
    serie_0: z.object({ timestamps: z.array(z.string()), values: z.array(z.coerce.number()) }),
  }),
});

const invalid = () =>
  new RadarError("invalid_response", "Radar response did not match the expected shape");

export function normalizeVectors(raw: unknown): Record<string, number> {
  const parsed = summarySchema.safeParse(raw);
  if (!parsed.success) throw invalid();
  return parsed.data.result.summary_0;
}

export function normalizeTrend(raw: unknown): TrendPoint[] {
  const parsed = seriesSchema.safeParse(raw);
  if (!parsed.success) throw invalid();
  const { timestamps, values } = parsed.data.result.serie_0;
  return timestamps.flatMap((ts, i) => {
    const value = values[i];
    return value === undefined ? [] : [{ ts, value }];
  });
}

export type RawResponses = { pairs: unknown; origins: unknown; targets: unknown };

export type Normalized = {
  pairs: AttackPair[];
  topOrigins: LocationShare[];
  topTargets: LocationShare[];
  sourceUpdatedAt: string | null;
  /** Pair rows that lacked an origin or a target, so no arc could be drawn. */
  incompletePairs: number;
};

function parse(raw: unknown) {
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) throw invalid();
  return parsed.data.result;
}

export function normalize(raw: RawResponses, geo: GeoService): Normalized {
  const [pairs, origins, targets] = [parse(raw.pairs), parse(raw.origins), parse(raw.targets)];
  const locate = (code: string): LatLng | undefined => {
    const centroid = geo.lookup(code);
    return centroid && [centroid.lat, centroid.lng];
  };

  const locations = (rows: z.infer<typeof rowSchema>[], side: "origin" | "target") =>
    rows.flatMap((row): LocationShare[] => {
      const code = row[`${side}CountryAlpha2`];
      const latLng = code ? locate(code) : undefined;
      if (!code || !latLng) return [];
      return [{ code, name: row[`${side}CountryName`] ?? code, share: row.value, latLng }];
    });

  let incompletePairs = 0;
  const arcs = pairs.top_0.flatMap((row): AttackPair[] => {
    const { originCountryAlpha2: from, targetCountryAlpha2: to, value: share } = row;
    if (!from || !to) {
      incompletePairs++;
      return [];
    }
    const fromLatLng = locate(from);
    const toLatLng = locate(to);
    return fromLatLng && toLatLng ? [{ from, to, share, fromLatLng, toLatLng }] : [];
  });

  const updated = [pairs, origins, targets].flatMap((r) => r.meta?.lastUpdated ?? []).sort();

  return {
    pairs: arcs,
    topOrigins: locations(origins.top_0, "origin"),
    topTargets: locations(targets.top_0, "target"),
    sourceUpdatedAt: updated.at(-1) ?? null,
    incompletePairs,
  };
}
