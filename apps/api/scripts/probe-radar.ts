/** Calls every Radar endpoint, prints the raw JSON and saves it to fixtures/. */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ConfigService } from "@nestjs/config";
import { validateEnv, type Env } from "../src/config/env";
import { RadarClient } from "../src/radar/radar.client";
import { RADAR_ENDPOINTS, type RadarEndpoint } from "../src/radar/radar.endpoints";

async function main(): Promise<void> {
  try {
    process.loadEnvFile(resolve(__dirname, "../.env"));
  } catch {
    // No .env file: rely on the shell environment.
  }
  const client = new RadarClient(new ConfigService<Env, true>(validateEnv(process.env)));
  const outDir = resolve(__dirname, "../fixtures");
  mkdirSync(outDir, { recursive: true });

  for (const endpoint of Object.keys(RADAR_ENDPOINTS) as RadarEndpoint[]) {
    try {
      const json = await client.fetch(endpoint, "1d");
      const text = JSON.stringify(json, null, 2);
      console.log(`\n=== ${endpoint} ${RADAR_ENDPOINTS[endpoint]} ===\n${text}`);
      writeFileSync(resolve(outDir, `${endpoint}.json`), `${text}\n`);
    } catch (error) {
      console.error(`${endpoint}: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}

void main();
