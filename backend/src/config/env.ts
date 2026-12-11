import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'postgresql:' || parsed.protocol === 'postgres:';
      } catch {
        return false;
      }
    }, 'DATABASE_URL must be a valid PostgreSQL connection string'),
  JWT_SECRET: z.string().min(1).default('dev-insecure-secret-change-in-production'),
  UPLOAD_DIR: z.string().min(1).default('/tmp/docuground-uploads'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default('gemini-embedding-001'),
  GEMINI_CHAT_MODEL: z.string().min(1).default('gemini-3.8-flash'),
  GEMINI_FALLBACK_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  CORS_ORIGIN: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

function parseEnv(rawEnv: NodeJS.ProcessEnv): EnvConfig {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formattedIssues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formattedIssues}`);
  }
  return result.data;
}

export const env: EnvConfig = parseEnv(process.env);
