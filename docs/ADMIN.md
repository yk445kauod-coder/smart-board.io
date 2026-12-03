# Platform Admin — `/app/admin`

> Production console for the Neon/Worker stack. The old D1 console in `worker/` is legacy and
> is **not** what this document describes.

## Access

`/app/admin` is visible only when `GET /api/me` returns `platformAdmin: true`. The Worker
decides this from `PLATFORM_ADMIN_EMAILS` (comma-separated) or `PLATFORM_ADMIN_USER_IDS`.
Every `/api/admin/*` request re-checks the same allowlist; hiding the link is not the control.

Add the owner account to the Worker secret/variable:

```bash
wrangler secret put PLATFORM_ADMIN_EMAILS --config wrangler-api.toml
# or set it in wrangler-api.toml [vars] for non-secret allowlists
```

## Screens

| Screen | What it does |
| --- | --- |
| Overview | Organisations, active/suspended counts, plan mix, MRR, AI usage today, storage, outstanding credits, manual payments, platform audit |
| Users and roles | Every membership; change `owner/admin/teacher/student`; last-owner demotion is rejected |
| Activation codes | Issue one-time codes for a plan, days and max uses; see redemptions per code |
| Feature flags | Turn Atlas, Science Lab, activation codes and admin preview on/off without a deploy |
| Read-only org preview | Counts, billing and last audit entries; every preview writes `platform_audit` |
| Manual payments | Record a bank/wallet transfer against an org for revenue reporting |
| Plans and balances | `/app/admin/billing`: change plan/status/seats/credit balance, suspend or reactivate |

## Activation code runbook

1. Confirm the money outside the app.
2. Open **إدارة المنصة → أكواد التفعيل**, choose plan, days and max uses.
3. Copy the code immediately; only a hash and the last four characters are stored.
4. Send it to the customer.
5. The customer opens **المؤسسة → كود التفعيل** and redeems it. The code is single-use per
   organisation and updates the plan, period end and credit ledger atomically.
6. Check **نظرة عامة** for the redemption count and **سجل إجراءات المنصة** for the audit row.

Never issue a code before confirming payment. The platform never stores the plaintext code.

## Database objects

`db/admin.sql` creates the security-definer functions used by the console:

- `admin_list_users`, `admin_set_member_role`
- `admin_create_activation_code`, `admin_list_activation_codes`, `billing_redeem_code`
- `admin_list_feature_flags`, `admin_set_feature_flag`
- `admin_record_payment`, `admin_list_manual_payments`
- `admin_report`, `admin_org_preview`, `admin_list_platform_audit`

`app_user` has no direct table grants on `activation_codes`, `activation_redemptions`,
`feature_flags`, `manual_payments` or `platform_audit`. Apply with:

```bash
pnpm db:migrate
```

## Limits

- Impersonation is **read-only preview**, not a substitute session; it cannot edit.
- Codes are hashed with SHA-256 over a normalised code; a database leak does not expose codes.
- The platform audit table is append-only from the app role.
- Refunds, org deletion and email delivery are not implemented.
