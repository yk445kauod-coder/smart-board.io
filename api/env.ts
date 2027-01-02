import type { OrgContext } from '../db/scoped';
import type { Pool } from '@neondatabase/serverless';

export interface AiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface Env {
  DATABASE_URL: string;
  NEON_AUTH_JWKS_URL: string;
  NEON_AUTH_BASE_URL: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  AWS_ENDPOINT_URL_S3: string;
  AWS_REGION: string;
  NEON_REALTIME_URL: string;
  NEON_REALTIME_SECRET: string;
  NEON_REALTIME_DB?: string;
  APP_ORIGIN?: string;
  ENVIRONMENT?: string;
  AI?: AiBinding;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  POLLINATIONS_API_KEY?: string;
  /** Set to 0 to turn the keyless Pollinations text layer off. */
  POLLINATIONS_ENABLED?: string;
  POLLINATIONS_MODEL?: string;
  CODECRAFT_API_KEY?: string;
  CODECRAFT_MODEL?: string;
  /** Gemini TTS only; never used as an LLM provider. */
  GEMINI_API_KEY?: string;
  GEMINI_TTS_MODEL?: string;
  OVH_AI_ENABLED?: string;
  OVH_AI_MODEL?: string;
  OVH_AI_BASE_URL?: string;
  BLOCKRUN_ENABLED?: string;
  BLOCKRUN_MODEL?: string;
  BLOCKRUN_BASE_URL?: string;
  KILO_ENABLED?: string;
  KILO_MODEL?: string;
  KILO_BASE_URL?: string;
  FREEAI_ENABLED?: string;
  FREEAI_API_KEY?: string;
  FREEAI_MODEL?: string;
  FREEAI_BASE_URL?: string;
  FREELLMAPI_BASE_URL?: string;
  FREELLMAPI_API_KEY?: string;
  FREELLMAPI_MODEL?: string;
  OMNIROUTE_BASE_URL?: string;
  OMNIROUTE_API_KEY?: string;
  OMNIROUTE_MODEL?: string;
  AI_MODEL?: string;
  AI_MOCK?: string;
  FEATURE_AI_AGENT?: string;
  AI_APPROVED_PROVIDERS?: string;
  AI_DAILY_ORG_LIMIT?: string;
  AI_DAILY_USER_LIMIT?: string;
  AI_DAILY_PLATFORM_LIMIT?: string;
  PLATFORM_ADMIN_EMAILS?: string;
  REQUIRE_VERIFIED_EMAIL?: string;
  PLATFORM_ADMIN_USER_IDS?: string;
  STORAGE_ORG_LIMIT_BYTES?: string;
  STORAGE_PLATFORM_LIMIT_BYTES?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export interface Variables {
  pool: Pool;
  user: AuthUser;
  org: OrgContext;
  requestId: string;
}

export type AppEnv = { Bindings: Env; Variables: Variables };
