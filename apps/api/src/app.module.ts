import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { LoggerModule } from "nestjs-pino";
import { AdminController } from "./admin/admin.controller";
import { validateEnv } from "./config/env";
import { HealthController } from "./health.controller";
import { PollerModule } from "./poller/poller.module";
import { RedisModule } from "./redis/redis.module";
import { SnapshotController } from "./snapshot/snapshot.controller";
import { StreamController } from "./stream/stream.controller";
import { StreamService } from "./stream/stream.service";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRoot({
      pinoHttp: {
        // Headers are never serialized, so tokens cannot reach the logs.
        serializers: {
          req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
        },
      },
    }),
    RedisModule,
    PollerModule,
  ],
  controllers: [HealthController, SnapshotController, AdminController, StreamController],
  providers: [StreamService],
})
export class AppModule {}
