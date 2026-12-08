import { z } from 'zod';

// Environment wiring only; business configuration is versioned data, never env
// (DEVELOPMENT_STANDARDS §7). Parse once at process start — invalid config must
// stop the process (fail closed).
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  GIT_COMMIT: z.string().min(1).default('unknown'),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment: ${result.error.message}`);
  }
  return result.data;
}
