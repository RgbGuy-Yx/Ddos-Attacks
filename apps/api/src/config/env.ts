import { z } from "zod";

const envSchema = z.object({
  CLOUDFLARE_API_TOKEN: z
    .string({ error: "CLOUDFLARE_API_TOKEN is required" })
    .trim()
    .min(1, "CLOUDFLARE_API_TOKEN is required"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
