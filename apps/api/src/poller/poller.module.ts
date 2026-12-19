import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { GeoService } from "../geo/geo.service";
import { RadarModule } from "../radar/radar.module";
import { SnapshotRepository } from "../snapshot/snapshot.repository";
import { PollerService } from "./poller.service";

@Module({
  imports: [ScheduleModule.forRoot(), RadarModule],
  providers: [PollerService, GeoService, SnapshotRepository],
  exports: [PollerService, SnapshotRepository],
})
export class PollerModule {}
