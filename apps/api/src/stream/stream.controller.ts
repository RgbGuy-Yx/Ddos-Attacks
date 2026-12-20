import { BadRequestException, Controller, Query, Sse } from "@nestjs/common";
import type { Observable } from "rxjs";
import { z } from "zod";
import { StreamService, type StreamMessage } from "./stream.service";

const layerSchema = z.enum(["l3", "l7"]).default("l3");

@Controller("stream")
export class StreamController {
  constructor(private readonly streams: StreamService) {}

  @Sse()
  stream(@Query("layer") layer: unknown): Observable<StreamMessage> {
    const parsed = layerSchema.safeParse(layer);
    if (!parsed.success) throw new BadRequestException("Invalid layer");
    return this.streams.stream(parsed.data);
  }
}
