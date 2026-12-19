import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnv } from "./config/env";
import { HealthController } from "./health.controller";
import { RadarModule } from "./radar/radar.module";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), RadarModule],
  controllers: [HealthController],
})
export class AppModule {}
