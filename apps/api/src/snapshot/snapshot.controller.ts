import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Res,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Snapshot } from "@ddos/shared";
import type { Response } from "express";
import { z } from "zod";
import type { Env } from "../config/env";
import { SnapshotRepository } from "./snapshot.repository";
import { isStale } from "./stale";

const RETRY_AFTER_SECONDS = 5;

const querySchema = z.object({
  layer: z.enum(["l3", "l7"]).default("l3"),
  // Radar has no hourly range, so 1h serves the 1d snapshot.
  range: z
    .enum(["1h", "1d", "7d"])
    .default("1d")
    .transform((range) => (range === "1h" ? "1d" : range)),
});

@Controller("snapshot")
export class SnapshotController {
  constructor(
    private readonly repository: SnapshotRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get()
  async get(
    @Query() query: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Snapshot> {
    const parsed = querySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid layer or range");

    const snapshot = await this.repository.getLatest(parsed.data).catch(() => {
      throw new ServiceUnavailableException({ error: "redis_unavailable" });
    });
    if (!snapshot) {
      response.setHeader("Retry-After", RETRY_AFTER_SECONDS);
      throw new ServiceUnavailableException({ error: "warming_up" });
    }
    const staleAfterMs = this.config.get("STALE_AFTER_MS", { infer: true });
    return { ...snapshot, stale: isStale(snapshot.fetchedAt, staleAfterMs) };
  }
}
