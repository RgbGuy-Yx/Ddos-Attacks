import { Module } from "@nestjs/common";
import { RadarClient } from "./radar.client";

@Module({ providers: [RadarClient], exports: [RadarClient] })
export class RadarModule {}
