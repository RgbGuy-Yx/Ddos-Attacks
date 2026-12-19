import { Injectable, Logger } from "@nestjs/common";
import centroids from "./country-centroids.json";

export type Centroid = { name: string; lat: number; lng: number };

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly centroids = new Map<string, Centroid>(Object.entries(centroids));

  lookup(code: string): Centroid | undefined {
    const centroid = this.centroids.get(code.toUpperCase());
    if (!centroid) this.logger.warn(`No centroid for country code "${code}"; skipping`);
    return centroid;
  }
}
