import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8010),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  PG_POOL_MAX: z.coerce.number().int().min(1).max(100).default(15),
  PG_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(30000),
  PG_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
  FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
  CONFIG_ENCRYPTION_KEY: z.string().min(1, "CONFIG_ENCRYPTION_KEY is required"),
  WEBHOOK_REPLAY_WINDOW_SEC: z.coerce.number().int().min(30).max(900).default(300)
});

export type EnvConfig = z.infer<typeof envSchema> & {
  corsOrigins: string[];
};

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const corsOrigins = parsed.data.CORS_ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  cachedEnv = { ...parsed.data, corsOrigins };
  return cachedEnv;
}
