import { existsSync, readFileSync } from 'node:fs';
import pg from 'pg';

const envFile = process.env.ENV_FILE ?? '.env.local';
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"(.*)"$/, '$1');
  }
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const defaults = [
  'https://smartboard-eg.pages.dev',
  'https://smartboardai.pages.dev',
  'https://*.smartboard-eg.pages.dev',
  'https://*.smartboardai.pages.dev',
  'https://smartboard-ai-staging.pages.dev',
  'https://*.smartboard-ai-staging.pages.dev',
  'http://localhost:3000',
  'http://localhost:4173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:8787',
  'http://localhost:5173',
  'http://localhost:8787',
  'tauri://localhost',
  'https://tauri.localhost',
];
const origins = (process.env.AUTH_TRUSTED_ORIGINS ?? defaults.join(','))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
const result = await client.query(
  'update neon_auth.project_config set trusted_origins = $1::jsonb, updated_at = now() returning endpoint_id, trusted_origins',
  [JSON.stringify(origins)],
);
console.log(JSON.stringify(result.rows));
await client.end();
