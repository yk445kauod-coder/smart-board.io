import { Pool } from 'pg';
import { S3Storage } from '../api/storage';

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL is required');
const endpoint = process.env.AWS_ENDPOINT_URL_S3;
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const region = process.env.AWS_REGION;
if (!endpoint || !accessKeyId || !secretAccessKey || !region) throw new Error('S3 environment is incomplete');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const storage = new S3Storage({ endpoint, accessKeyId, secretAccessKey, region });
const files = await storage.list('');
const byOrg = new Map<string, number>();
for (const file of files) {
  const orgId = file.key.split('/')[0] ?? '';
  if (!uuid.test(orgId)) {
    console.warn('skip object outside org prefix', file.key);
    continue;
  }
  byOrg.set(orgId, (byOrg.get(orgId) ?? 0) + file.size);
}

const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: true } });
try {
  await pool.query('BEGIN');
  // One-off reconciliation: run while uploads are paused. Reserved bytes are
  // preserved so an in-flight upload is not double counted.
  await pool.query('update storage_usage set used_bytes = 0, updated_at = now()');
  const existing = new Set((await pool.query<{ id: string }>('select id from organizations')).rows.map((row) => row.id));
  const total = [...byOrg.values()].reduce((sum, bytes) => sum + bytes, 0);
  for (const [orgId, bytes] of byOrg) {
    if (!existing.has(orgId)) {
      console.warn('skip objects for missing organisation', orgId);
      continue;
    }
    await pool.query(
      `insert into storage_usage (org_id, used_bytes, reserved_bytes)
       values ($1, $2, 0)
       on conflict (org_id) do update set used_bytes = excluded.used_bytes, updated_at = now()`,
      [orgId, bytes],
    );
  }
  await pool.query('update storage_budget set used_bytes = $1, updated_at = now() where id = true', [total]);
  await pool.query('COMMIT');
  console.log(JSON.stringify({ objects: files.length, orgs: byOrg.size, bytes: total }));
} catch (error) {
  await pool.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  await pool.end();
}
