import { NotFoundException, UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import { AdminGuard } from "./admin.guard";

const guard = (token?: string) =>
  new AdminGuard({ get: () => token } as unknown as ConfigService<Env, true>);

const request = (authorization?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
  }) as unknown as ExecutionContext;

describe("AdminGuard", () => {
  it("hides the route when no token is configured", () => {
    expect(() => guard().canActivate(request("Bearer anything"))).toThrow(NotFoundException);
  });

  it("accepts only the configured bearer token", () => {
    const secret = guard("a-long-admin-secret");
    expect(secret.canActivate(request("Bearer a-long-admin-secret"))).toBe(true);
    expect(() => secret.canActivate(request("Bearer wrong"))).toThrow(UnauthorizedException);
    expect(() => secret.canActivate(request())).toThrow(UnauthorizedException);
  });
});
