import { z } from "zod";

/** Treats `NAME=` in a .env file the same as an unset variable. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const envSchema = z
  .object({
    CLOUDFLARE_API_TOKEN: z
      .string({ error: "CLOUDFLARE_API_TOKEN is required" })
      .trim()
      .min(1, "CLOUDFLARE_API_TOKEN is required"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    WEB_ORIGIN: z.url().default("http://localhost:3000"),
    REDIS_URL: z.url().default("redis://localhost:6379"),
    POLL_INTERVAL_MS: z.coerce.number().int().min(5000).default(600_000),
    STALE_AFTER_MS: optional(z.coerce.number().int().positive()),
    EVENTS_PER_SEC: z.coerce.number().positive().max(100).default(5),
    ADMIN_TOKEN: optional(z.string().min(16, "ADMIN_TOKEN must be at least 16 characters")),
  })
  .transform((env) => ({
    ...env,
    STALE_AFTER_MS: env.STALE_AFTER_MS ?? env.POLL_INTERVAL_MS * 2,
  }));

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
