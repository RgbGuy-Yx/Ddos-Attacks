import { GeoService } from "../geo/geo.service";
import { RadarError } from "../radar/radar.errors";
import { normalize } from "./normalizer";

const response = (rows: object[], lastUpdated = "2026-01-01T00:00:00Z") => ({
  success: true,
  result: { meta: { lastUpdated }, top_0: rows },
});

describe("normalize", () => {
  const geo = new GeoService();

  it("converts shares to numbers and adds coordinates", () => {
    const result = normalize(
      {
        pairs: response([
          { originCountryAlpha2: "US", targetCountryAlpha2: "DE", value: "12.5" },
          { originCountryAlpha2: "US", value: "3" },
        ]),
        origins: response([{ originCountryAlpha2: "US", originCountryName: "USA", value: "40" }]),
        targets: response([], "2026-01-02T00:00:00Z"),
      },
      geo,
    );
    expect(result.pairs).toMatchObject([{ from: "US", to: "DE", share: 12.5 }]);
    expect(result.incompletePairs).toBe(1);
    expect(result.topOrigins).toMatchObject([{ code: "US", name: "USA", share: 40 }]);
    expect(result.sourceUpdatedAt).toBe("2026-01-02T00:00:00Z");
  });

  it("rejects an unexpected response shape", () => {
    const empty = response([]);
    expect(() => normalize({ pairs: {}, origins: empty, targets: empty }, geo)).toThrow(RadarError);
  });
});
