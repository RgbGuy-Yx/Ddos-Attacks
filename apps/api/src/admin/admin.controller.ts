import { ConflictException, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { PollerService } from "../poller/poller.service";
import { AdminGuard } from "./admin.guard";

@Controller("admin")
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly poller: PollerService) {}

  @Post("refresh")
  @HttpCode(202)
  async refresh(): Promise<{ status: "started" }> {
    const result = await this.poller.start("admin");
    if (!result.started) throw new ConflictException({ error: "poll_in_progress" });
    return { status: "started" };
  }
}
