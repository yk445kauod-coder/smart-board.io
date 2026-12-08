import { Pool } from 'pg';
import { emptyDoc } from '../../shared/board/model';
import {
  createBoard,
  createBoardShare,
  createProject,
  updateOrg,
  ensureWorkspace,
  getConsent,
  getOrgOnboarding,
  saveOrgOnboarding,
  hasBoardShare,
  recordAiUsage,
  revokeBoardShares,
  saveConsent,
  countAiUsageToday,
  reserveAiQuota,
  finishAiQuota,
  getAiQuotaSnapshot,
  setAiEnabled,
  reserveStorage,
  releaseStorage,
  getStorageSnapshot,
  getProject,
  listProjects,
  listAiProviderConfigs,
  setAiProviderConfig,
  resetAiProviderConfig,
  getBillingSnapshot,
  setBillingAdmin,
  consumeOrgCredit,
  refundOrgCredit,
  listBillingAdmin,
  createActivationCode,
  redeemActivationCode,
  listActivationCodes,
  listAdminUsers,
  adminReport,
  adminOrgPreview,
  listFeatureFlags,
  type UserIdentity,
} from '../../db/repo';
import { hashActivationCode } from '../../shared/admin/code';
import { createKnowledgeDocument, deleteKnowledgeDocument, listKnowledgeDocuments, searchKnowledge } from '../../db/knowledge';
import { withOrg, withUser } from '../../db/scoped';
import { sql } from 'drizzle-orm';

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.log('ISOLATION SKIP - DATABASE_URL is not set');
  process.exit(0);
}
const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: true } });
let failures = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? 'ok' : 'FAIL'} - ${name}`);
  if (!ok) failures += 1;
}

const stamp = Date.now().toString(36);
const userA: UserIdentity = { id: `test-a-${stamp}`, email: `a-${stamp}@example.test`, name: 'أ' };
const userB: UserIdentity = { id: `test-b-${stamp}`, email: `b-${stamp}@example.test`, name: 'ب' };
const orgIds: string[] = [];
const codeIds: string[] = [];

try {
  const orgsA = await ensureWorkspace(pool, userA);
  const orgsB = await ensureWorkspace(pool, userB);
  check('ensureWorkspace creates one org per user', orgsA.length === 1 && orgsB.length === 1);
  const orgA = orgsA[0]!;
  const orgB = orgsB[0]!;
  orgIds.push(orgA.id, orgB.id);
  check('listOrgs returns own org only', (await ensureWorkspace(pool, userA)).every((o) => o.id === orgA.id));

  const ctxA = { orgId: orgA.id, userId: userA.id, role: 'owner' as const };
  const ctxB = { orgId: orgB.id, userId: userB.id, role: 'owner' as const };
  const renamed = await updateOrg(pool, ctxA, { name: 'مساحة الاختبار', kind: 'shared' });
  check('owner can rename and retype a workspace', renamed.name === 'مساحة الاختبار' && renamed.kind === 'shared');
  const orgAfterUpdate = (await ensureWorkspace(pool, userA)).find((o) => o.id === orgA.id);
  check('workspace update is persisted', orgAfterUpdate?.name === 'مساحة الاختبار' && orgAfterUpdate?.kind === 'shared');
  const freeBilling = await getBillingSnapshot(pool, ctxA);
  check('new org gets the free plan and an unlimited credit balance', freeBilling.plan?.id === 'free' && freeBilling.billing?.creditBalance === null);
  const unlimitedCharge = await consumeOrgCredit(pool, ctxA, 1, 'test_ai');
  check('unlimited orgs are not charged credits', unlimitedCharge.ok && !unlimitedCharge.charged);

  await setBillingAdmin(pool, userA.id, orgA.id, {
    planId: 'school', status: 'active', seats: 5, creditBalance: 10, reason: 'test_topup',
  });
  const charged = await consumeOrgCredit(pool, ctxA, 3, 'test_ai', 'req-1');
  check('credit consumption is atomic and returns the new balance', charged.ok && charged.charged && charged.balance === 7);
  const insufficient = await consumeOrgCredit(pool, ctxA, 8, 'test_ai', 'req-2');
  check('credit consumption rejects an insufficient balance', !insufficient.ok && insufficient.reason === 'insufficient_credits' && insufficient.balance === 7);
  await refundOrgCredit(pool, ctxA, 2, 'test_refund', 'req-3');
  const afterRefund = await getBillingSnapshot(pool, ctxA);
  check('refunds and admin top-ups are written to the ledger', afterRefund.billing?.creditBalance === 9 && afterRefund.ledger.length >= 3);
  const orgBBilling = await getBillingSnapshot(pool, ctxB);
  check('another org cannot see this ledger', orgBBilling.billing?.creditBalance === null && orgBBilling.ledger.length === 0);
  const adminRows = await listBillingAdmin(pool, userA.id);
  check('platform billing list includes both organisations', adminRows.some((r) => r.orgId === orgA.id) && adminRows.some((r) => r.orgId === orgB.id));

  const projectA = await createProject(pool, ctxA, { title: 'مشروع أ', description: '' });
  const projectB = await createProject(pool, ctxB, { title: 'مشروع ب', description: '' });
  check('project created in org A', Boolean(projectA?.id));
  const boardA = await createBoard(pool, ctxA, { projectId: projectA!.id, title: 'سبورة أ', doc: emptyDoc() });
  const share = await createBoardShare(pool, ctxA, boardA!.id, 7);
  check('board share token opens the board for its org only', await hasBoardShare(pool, ctxA, boardA!.id, share.token));
  check('board share token is rejected in another org', !(await hasBoardShare(pool, ctxB, boardA!.id, share.token)));
  await revokeBoardShares(pool, ctxA, boardA!.id);
  check('revoked board share token is rejected', !(await hasBoardShare(pool, ctxA, boardA!.id, share.token)));

  await saveConsent(pool, userA.id, { ageBand: 'adult', guardianConsent: false });
  const consentA = await getConsent(pool, userA.id);
  check('consent roundtrips for its own user', consentA?.ageBand === 'adult');
  check('RLS hides another user consent', (await getConsent(pool, userB.id)) === null);
  await saveConsent(pool, userB.id, { ageBand: 'minor', guardianConsent: true, guardianEmail: 'guardian@example.test' });
  check('minor guardian consent is stored', (await getConsent(pool, userB.id))?.guardianConsent === true);

  const onboarding = await saveOrgOnboarding(pool, ctxA, {
    role: 'teacher', subject: 'رياضيات', grades: 'الخامس، السادس', goal: 'فصل كامل', skipped: false,
  });
  check('onboarding profile is persisted with class and subject records',
    onboarding.profile?.role === 'teacher'
    && onboarding.classes.map((item) => item.name).join(',') === 'الخامس,السادس'
    && onboarding.subjects.some((item) => item.name === 'رياضيات'));
  const onboardingAgain = await saveOrgOnboarding(pool, ctxA, {
    role: 'center', subject: 'رياضيات', grades: 'الخامس', goal: '', skipped: true,
  });
  check('onboarding upsert is idempotent and keeps existing records',
    onboardingAgain.profile?.role === 'center'
    && onboardingAgain.classes.length === 2
    && onboardingAgain.subjects.length === 1);
  check('onboarding read is scoped to its org', (await getOrgOnboarding(pool, ctxB)).profile === null);
  const onboardingCross = await withOrg(pool, ctxB, (db) =>
    db.execute<{ n: number }>(sql`select count(*)::int as n from org_profiles where org_id = ${orgA.id}`),
  );
  check('RLS hides onboarding from another org', onboardingCross.rows[0]?.n === 0);
  let onboardingBlocked = false;
  try {
    await withOrg(pool, ctxB, (db) =>
      db.execute(sql`insert into org_profiles (org_id, role) values (${orgA.id}, 'teacher')`),
    );
  } catch {
    onboardingBlocked = true;
  }
  check('RLS rejects writing onboarding into another org', onboardingBlocked);

  const aProjects = await listProjects(pool, ctxA);
  check('org A sees only its project', aProjects.length === 1 && aProjects[0]?.id === projectA!.id);
  check('org A cannot read org B project via repo', (await getProject(pool, ctxA, projectB!.id)) === null);

  await recordAiUsage(pool, ctxA, {
    provider: 'test',
    model: 'test-model',
    task: 'draw',
    status: 'success',
    latencyMs: 12,
  });
  check('AI usage is counted for its own org/user', (await countAiUsageToday(pool, ctxA, 'user')) === 1);
  const aiCross = await withOrg(pool, ctxB, (db) =>
    db.execute<{ n: number }>(sql`select count(*)::int as n from ai_usage where org_id = ${orgA.id}`),
  );
  check('RLS hides AI usage from another org', aiCross.rows[0]?.n === 0);
  let aiBlocked = false;
  try {
    await withOrg(pool, ctxB, (db) =>
      db.execute(sql`insert into ai_usage (org_id, user_id, provider, model, task, status) values (${orgA.id}, ${userB.id}, 'x', 'x', 'draw', 'success')`),
    );
  } catch {
    aiBlocked = true;
  }
  check('RLS rejects writing AI usage into another org', aiBlocked);

  const quotaAttempts = await Promise.allSettled(
    Array.from({ length: 10 }, () => reserveAiQuota(pool, ctxA, {
      task: 'draw', org: 100, user: 5, platform: 1_000_000,
    })),
  );
  const quotaReservations = quotaAttempts.flatMap((result) =>
    result.status === 'fulfilled' && result.value.ok && result.value.id ? [result.value.id] : [],
  );
  check('AI quota admits exactly the remaining daily slots under concurrency', quotaReservations.length === 5);
  const ledgerBefore = await countAiUsageToday(pool, ctxA, 'user');
  for (const id of quotaReservations) {
    await finishAiQuota(pool, ctxA, id, { status: 'success', provider: 'test', model: 'test', latencyMs: 1 });
  }
  const quotaSnapshot = await getAiQuotaSnapshot(pool, ctxA);
  check('AI quota counts committed reservations', quotaSnapshot.used.user === 5 && quotaSnapshot.used.org === 5);
  const ledgerAfter = await countAiUsageToday(pool, ctxA, 'user');
  check('AI quota finish writes the detailed ledger', ledgerAfter === ledgerBefore + quotaReservations.length);
  const platformLimited = await reserveAiQuota(pool, ctxA, { task: 'draw', org: 100, user: 100, platform: 5 });
  check('AI platform cap blocks the next slot', !platformLimited.ok && platformLimited.reason === 'platform_limit');

  let quotaRlsBlocked = false;
  try {
    await withOrg(pool, ctxB, (db) => db.execute(sql`select count(*) from ai_quota_reservations`));
  } catch {
    quotaRlsBlocked = true;
  }
  check('app_user cannot read the quota reservation table directly', quotaRlsBlocked);
  let quotaOrgMismatch = false;
  try {
    await withOrg(pool, ctxB, (db) =>
      db.execute(sql`select public.ai_quota_snapshot(${orgA.id}::uuid, ${userB.id})`),
    );
  } catch {
    quotaOrgMismatch = true;
  }
  check('quota function rejects a mismatched org context', quotaOrgMismatch);

  try {
    await setAiEnabled(pool, ctxA, false);
    const disabled = await reserveAiQuota(pool, ctxA, { task: 'draw', org: 100, user: 100, platform: 1_000_000 });
    check('platform kill switch blocks new AI reservations', !disabled.ok && disabled.reason === 'disabled');
  } finally {
    await setAiEnabled(pool, ctxA, true);
  }

  const attempts = await Promise.allSettled(
    Array.from({ length: 10 }, () => reserveStorage(pool, ctxA, 1, { orgBytes: 5, platformBytes: 1_000_000 })),
  );
  const reserved = attempts.filter((result) => result.status === 'fulfilled').length;
  check('storage quota admits exactly the remaining capacity under concurrency', reserved === 5);
  for (const result of attempts) {
    if (result.status === 'fulfilled') await releaseStorage(pool, ctxA, 1);
  }
  const afterRelease = await getStorageSnapshot(pool, ctxA);
  check('storage reservations are released', afterRelease?.reservedBytes === 0 && afterRelease.usedBytes === 0);

  const baseline = await getStorageSnapshot(pool, ctxA);
  const platformCap = (baseline?.platformUsedBytes ?? 0) + 1;
  await reserveStorage(pool, ctxA, 1, { orgBytes: 10, platformBytes: platformCap });
  let platformBlocked = false;
  try {
    await reserveStorage(pool, ctxA, 1, { orgBytes: 10, platformBytes: platformCap });
  } catch {
    platformBlocked = true;
  }
  check('platform storage budget blocks the second byte', platformBlocked);
  await releaseStorage(pool, ctxA, 1);

  const storageCross = await withOrg(pool, ctxB, (db) =>
    db.execute<{ n: number }>(sql`select count(*)::int as n from storage_usage where org_id = ${orgA.id}`),
  );
  check('RLS hides storage usage from another org', storageCross.rows[0]?.n === 0);

  const rlsCross = await withOrg(pool, ctxA, (db) =>
    db.execute<{ n: number }>(sql`select count(*)::int as n from projects where org_id = ${orgB.id}`),
  );
  check('RLS hides org B rows from org A', rlsCross.rows[0]?.n === 0);

  const rlsOwn = await withOrg(pool, ctxA, (db) =>
    db.execute<{ n: number }>(sql`select count(*)::int as n from projects where org_id = ${orgA.id}`),
  );
  check('RLS exposes org A rows to org A', rlsOwn.rows[0]?.n === 1);

  let blocked = false;
  try {
    await withOrg(pool, ctxA, (db) =>
      db.execute(sql`insert into projects (org_id, title, created_by) values (${orgB.id}, 'تسريب', ${userA.id})`),
    );
  } catch {
    blocked = true;
  }
  check('RLS rejects writing into another org', blocked);

  let missingCtx = false;
  try {
    await withOrg(pool, { orgId: '', userId: userA.id, role: 'owner' }, async () => undefined);
  } catch {
    missingCtx = true;
  }
  check('query layer rejects missing org context', missingCtx);

  let directProviderRead = false;
  try {
    await withOrg(pool, ctxA, (db) => db.execute(sql`select * from ai_provider_config`));
  } catch {
    directProviderRead = true;
  }
  check('app_user cannot read ai_provider_config directly', directProviderRead);

  await setAiProviderConfig(pool, userA.id, {
    providerId: 'blockrun',
    enabled: false,
    model: 'nvidia/nemotron-3-ultra-550b',
    baseUrl: 'https://blockrun.ai/api/v1',
    priority: 7,
  });
  const providerConfigs = await listAiProviderConfigs(pool, userA.id);
  check('platform provider config roundtrips through security-definer functions', providerConfigs.blockrun?.priority === 7 && providerConfigs.blockrun?.enabled === false);
  await resetAiProviderConfig(pool, userA.id, 'blockrun');
  check('platform provider config can be reset', !(await listAiProviderConfigs(pool, userA.id)).blockrun);

  const codePlain = `SB-TEST-${stamp.slice(-4).toUpperCase()}-TEST`;
  const codeHash = await hashActivationCode(codePlain);
  const createdCode = await createActivationCode(pool, userA.id, {
    codeHash, hint: 'TEST', planId: 'school', days: 30, maxUses: 1, expiresAt: null,
  });
  codeIds.push(createdCode.id);
  const redeemed = await redeemActivationCode(pool, ctxB, codeHash);
  check('activation code upgrades the plan and credits the ledger', redeemed.ok && redeemed.planId === 'school' && redeemed.credits === 5000);
  const redeemedAgain = await redeemActivationCode(pool, ctxB, codeHash);
  check('activation code cannot be redeemed twice by the same org', !redeemedAgain.ok && ['already_redeemed', 'code_exhausted'].includes(redeemedAgain.reason ?? ''));
  const codes = await listActivationCodes(pool, userA.id);
  check('platform owner sees activation code usage', codes.some((code) => code.id === createdCode.id && code.uses === 1));
  const adminUsers = await listAdminUsers(pool, userA.id);
  check('platform owner lists memberships across orgs', adminUsers.some((row) => row.orgId === orgA.id) && adminUsers.some((row) => row.orgId === orgB.id));
  const report = await adminReport(pool, userA.id);
  check('platform report aggregates orgs and payments', report.orgs >= 2 && report.activationRedemptions >= 1);
  const preview = await adminOrgPreview(pool, userA.id, orgA.id);
  check('read-only org preview returns counts and billing', preview.org.id === orgA.id && preview.counts.members >= 1 && preview.billing?.planId === 'school');
  const flags = await listFeatureFlags(pool, userA.id);
  check('feature flags are readable and seeded', flags.some((flag) => flag.key === 'atlas'));

  let actorMismatch = false;
  try {
    await withOrg(pool, ctxB, (db) => db.execute(sql`select public.set_ai_provider_config('blockrun', true, null, null, 1, ${userA.id})`));
  } catch {
    actorMismatch = true;
  }
  check('provider config rejects a mismatched actor', actorMismatch);

  const vector = Array.from({ length: 1024 }, (_, index) => index === 0 ? 1 : 0);
  const knowledgeDoc = await createKnowledgeDocument(pool, ctxA, {
    title: 'كتاب العلوم',
    kind: 'pdf',
    sourceName: 'science.pdf',
    pages: 12,
    text: 'الماء يتبخر ثم يتكاثف ثم يهطل.',
    chunks: ['الماء يتبخر ثم يتكاثف ثم يهطل.'],
    vectors: [vector],
    model: '@cf/baai/bge-m3',
  });
  check('knowledge document stores chunks with vectors', knowledgeDoc.chunks === 1);
  const ownDocs = await listKnowledgeDocuments(pool, ctxA);
  check('org A lists its own knowledge document', ownDocs.some((doc) => doc.id === knowledgeDoc.id));
  const otherDocs = await listKnowledgeDocuments(pool, ctxB);
  check('org B cannot list org A knowledge documents', otherDocs.every((doc) => doc.id !== knowledgeDoc.id));
  const ownHits = await searchKnowledge(pool, ctxA, vector, 3);
  check('org A retrieves its own knowledge chunk', ownHits.some((hit) => hit.title === 'كتاب العلوم'));
  const otherHits = await searchKnowledge(pool, ctxB, vector, 3);
  check('org B cannot retrieve org A knowledge chunks', otherHits.length === 0);
  check('org B cannot delete org A knowledge document', !(await deleteKnowledgeDocument(pool, ctxB, knowledgeDoc.id)));
} catch (error) {
  console.error('ERROR', error);
  failures += 1;
} finally {
  const client = await pool.connect();
  try {
    for (const orgId of orgIds) {
      await client.query('BEGIN');
      await client.query("select set_config('app.current_org_id', $1, true)", [orgId]);
      await client.query('delete from audit_log where org_id = $1', [orgId]);
      await client.query('delete from organizations where id = $1', [orgId]);
      await client.query('COMMIT');
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('cleanup failed', error);
    for (const codeId of codeIds) {
      await client.query('delete from activation_codes where id = $1', [codeId]);
    }
    await client.query("delete from platform_audit where actor_user_id like 'test-%'");
  } finally {
    client.release();
    await withUser(pool, userA.id, (db) => db.execute(sql`delete from user_consents where user_id = ${userA.id}`)).catch(() => undefined);
    await withUser(pool, userB.id, (db) => db.execute(sql`delete from user_consents where user_id = ${userB.id}`)).catch(() => undefined);
    await pool.end();
  }
}
console.log(failures === 0 ? 'ISOLATION PASS' : `ISOLATION FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
