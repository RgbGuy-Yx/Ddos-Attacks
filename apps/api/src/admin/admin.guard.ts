import { createHash, timingSafeEqual } from "node:crypto";
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import type { Env } from "../config/env";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Admin routes do not exist unless ADMIN_TOKEN is set. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const token = this.config.get("ADMIN_TOKEN", { infer: true });
    if (!token) throw new NotFoundException();
    const header = context.switchToHttp().getRequest<Request>().headers.authorization ?? "";
    if (!timingSafeEqual(digest(header), digest(`Bearer ${token}`))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
