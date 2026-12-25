import { z } from 'zod';

const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  GCP_PROJECT_ID: z.string().min(1),
  GCP_REGION: z.string().default('us-central1'),
  FIRESTORE_DATABASE_ID: z.string().default('careerlens-db'),
  GOOGLE_CLOUD_LOCATION: z.string().default('global'),
  GOOGLE_GENAI_USE_ENTERPRISE: z.string().default('true'),
  GCS_BUCKET_NAME: z.string().min(1),
  CLOUD_TASKS_QUEUE: z.string().default('careerlens-jobs'),
  CLOUD_RUN_URL: z.string().url().optional(),
  TASK_INVOKER_SA_EMAIL: z.string().email().optional(),
  SESSION_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_API_KEY: z.string().optional(),
  GOOGLE_SEARCH_API_KEY: z.string().optional(),
  GOOGLE_SEARCH_ENGINE_ID: z.string().optional(),
  YOUTUBE_API_KEY: z.string().optional(),
  NEWS_API_KEY: z.string().optional(),
  REDDIT_CLIENT_ID: z.string().optional(),
  REDDIT_CLIENT_SECRET: z.string().optional(),
  REDDIT_USER_AGENT: z.string().default('CareerLens/1.0'),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  cached = ServerEnvSchema.parse(process.env);
  return cached;
}
