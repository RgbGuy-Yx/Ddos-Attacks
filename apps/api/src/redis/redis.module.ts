import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";
import type { Env } from "../config/env";

export const REDIS = Symbol("REDIS");

export function createRedis(url: string): Redis {
  const logger = new Logger("Redis");
  const redis = new Redis(url, {
    // Fail requests quickly while Redis is down; reconnection carries on in the background.
    maxRetriesPerRequest: 1,
    commandTimeout: 5000,
    retryStrategy: (attempt) => Math.min(attempt * 200, 5000),
  });

  // Log state changes only: ioredis emits an error on every failed reconnect.
  let down = false;
  redis.on("error", (error: Error) => {
    if (!down) logger.error(`Connection error: ${error.message}`);
    down = true;
  });
  redis.on("ready", () => {
    down = false;
    logger.log("Connected");
  });
  return redis;
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createRedis(config.get("REDIS_URL", { infer: true })),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }
}
