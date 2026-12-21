import { z } from "zod";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  JWT_SECRET: z.string().min(8).default("krikbuzz-live-dev-jwt-secret-key-2026"),
  JWT_REFRESH_SECRET: z.string().min(8).default("krikbuzz-live-dev-refresh-secret-key-2026"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  SIMULATOR_ENABLED: z.string().default("true"),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(200).default(3000),
  SIMULATOR_DETERMINISTIC: z.string().default("false"),
  CRICKET_PROVIDER: z.string().default("none"),
  SPORTMONKS_API_TOKEN: z.string().optional(),
  ENTITY_SPORT_TOKEN: z.string().optional(),
  ENTITYSPORT_API_TOKEN: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:admin@krikbuzz.live"),
});

export const env = envSchema.parse(process.env);
