import { Module, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { Snapshot } from "@ddos/shared";
import { Subject } from "rxjs";
import { SnapshotRepository } from "../snapshot/snapshot.repository";
import { StreamController } from "./stream.controller";
import { StreamService } from "./stream.service";

const snapshot: Snapshot = {
  layer: "l3",
  range: "1d",
  fetchedAt: new Date().toISOString(),
  sourceUpdatedAt: null,
  pairs: [{ from: "US", to: "DE", share: 100, fromLatLng: [38, -97], toLatLng: [51, 9] }],
  topOrigins: [],
  topTargets: [],
  vectors: {},
  trend: [],
  stale: false,
};

const repository = {
  updates$: new Subject<Snapshot>(),
  peek: ({ layer }: { layer: string }) => (layer === "l3" ? snapshot : null),
};

@Module({
  controllers: [StreamController],
  providers: [
    StreamService,
    { provide: SnapshotRepository, useValue: repository },
    { provide: ConfigService, useValue: { get: () => 50 } },
  ],
})
class TestModule {}

describe("GET /stream", () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    app = await NestFactory.create(TestModule, { logger: false });
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });

  afterAll(() => app.close());

  it("sends hello and an attacks batch within 2s", async () => {
    const response = await fetch(`${url}/stream?layer=l3`, { signal: AbortSignal.timeout(2000) });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    while (!/event: attacks\n(?:id: .*\n)?data: .*\n/.test(text)) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
    }
    await reader.cancel();

    expect(text).toContain("event: hello");
    const data = /event: attacks\n(?:id: .*\n)?data: (.*)\n/.exec(text)![1]!;
    expect(JSON.parse(data)[0]).toMatchObject({ layer: "l3", from: "US", to: "DE" });
  });

  it("rejects an unknown layer", async () => {
    const response = await fetch(`${url}/stream?layer=l4`);
    expect(response.status).toBe(400);
  });
});
