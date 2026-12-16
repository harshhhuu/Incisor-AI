import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { z } from "zod";

// Dynamically load the root .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootEnvPath = join(__dirname, "../../../../.env");

if (existsSync(rootEnvPath)) {
  process.loadEnvFile(rootEnvPath);
} else {
  const cwdEnvPath = join(process.cwd(), ".env");
  const parentCwdEnvPath = join(process.cwd(), "../..", ".env");
  if (existsSync(cwdEnvPath)) {
    process.loadEnvFile(cwdEnvPath);
  } else if (existsSync(parentCwdEnvPath)) {
    process.loadEnvFile(parentCwdEnvPath);
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().default("file:./incisor.db"),
  CORAL_SQL_ENDPOINT: z.string().url().optional().or(z.literal("")),
  CORAL_API_KEY: z.string().optional().or(z.literal("")),

  GITHUB_PAT: z.string().optional().or(z.literal("")),
  SLACK_BOT_TOKEN: z.string().optional().or(z.literal("")),
  LINEAR_API_KEY: z.string().optional().or(z.literal("")),
  SENTRY_API_KEY: z.string().optional().or(z.literal("")),
  PINECONE_API_KEY: z.string().optional().or(z.literal("")),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().default(120)
});

export const env = envSchema.parse(process.env.INCISOR_OFFLINE === "true" ? {
  ...process.env, GITHUB_PAT:"", SLACK_BOT_TOKEN:"", LINEAR_API_KEY:"", SENTRY_API_KEY:"", PINECONE_API_KEY:"", CORAL_SQL_ENDPOINT:"", CORAL_API_KEY:""
}:process.env);

