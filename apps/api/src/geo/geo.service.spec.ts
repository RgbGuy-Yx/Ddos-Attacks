import { Logger } from "@nestjs/common";
import { GeoService } from "./geo.service";

describe("GeoService", () => {
  const geo = new GeoService();

  it("finds a centroid regardless of code case", () => {
    expect(geo.lookup("us")?.name).toBe("United States");
  });

  it("logs and returns undefined for unknown codes", () => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation();
    expect(geo.lookup("ZZ")).toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});
