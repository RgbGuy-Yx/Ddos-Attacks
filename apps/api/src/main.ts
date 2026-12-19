import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { AppModule } from "./app.module";
import type { Env } from "./config/env";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.setGlobalPrefix("api");
  app.enableCors({ origin: config.get("WEB_ORIGIN", { infer: true }) });
  await app.listen(config.get("PORT", { infer: true }));
}

void bootstrap();
