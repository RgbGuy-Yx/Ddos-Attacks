import type { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import { RadarClient } from "./radar.client";

describe("RadarClient error kinds", () => {
  const client = new RadarClient({ get: () => "token" } as unknown as ConfigService<Env, true>);
  const reply = (status: number, code: number) =>
    jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ errors: [{ code }] }), { status }));

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [400, 9106, "auth"],
    [401, 10000, "auth"],
    [400, 1000, "http"],
    [429, 971, "rate_limit"],
  ])("maps HTTP %i with code %i to %s", async (status, code, kind) => {
    reply(status, code);
    await expect(client.fetch("l3Pairs", "1d")).rejects.toMatchObject({ kind });
  });
});
