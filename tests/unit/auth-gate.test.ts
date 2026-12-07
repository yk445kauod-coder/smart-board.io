import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { Hono } from 'hono';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { requireAuth } from '../../api/auth';

let server: Server;
let base = '';
let privateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  privateKey = pair.privateKey as CryptoKey;
  const jwk = await exportJWK(pair.publicKey);
  jwk.kid = 'test-key';
  jwk.alg = 'EdDSA';
  jwk.use = 'sig';
  server = createServer((_req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no test port');
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

async function token(emailVerified: boolean) {
  return new SignJWT({ email: 'teacher@example.test', email_verified: emailVerified })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setIssuer(base)
    .setAudience(base)
    .setSubject('user-1')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

const env = () => ({
  NEON_AUTH_BASE_URL: base,
  NEON_AUTH_JWKS_URL: `${base}/jwks`,
  REQUIRE_VERIFIED_EMAIL: '1',
});

function app() {
  const api = new Hono();
  api.get('/api/me', requireAuth, (c) => c.json({ ok: true }));
  api.get('/api/orgs/org-1/projects', requireAuth, (c) => c.json({ ok: true }));
  return api;
}

describe('email verification gate', () => {
  it('allows an unverified account to reach /api/me', async () => {
    const response = await app().request('/api/me', { headers: { authorization: `Bearer ${await token(false)}` } }, env());
    expect(response.status).toBe(200);
  });

  it('rejects an unverified account from organisation data', async () => {
    const response = await app().request(
      '/api/orgs/org-1/projects',
      { headers: { authorization: `Bearer ${await token(false)}` } },
      env(),
    );
    expect(response.status).toBe(403);
    expect(await response.text()).toBe('email_not_verified');
  });

  it('allows a verified account', async () => {
    const response = await app().request(
      '/api/orgs/org-1/projects',
      { headers: { authorization: `Bearer ${await token(true)}` } },
      env(),
    );
    expect(response.status).toBe(200);
  });

  it('rejects a missing token', async () => {
    const response = await app().request('/api/orgs/org-1/projects', {}, env());
    expect(response.status).toBe(401);
  });
});
