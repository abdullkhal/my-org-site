# PIIK V6 hosted handover · 25 December 2026 UTC

[Open public staging](https://piik-v6-staging.maltedlabel64.chatgpt.site) · [Guest inbox](https://piik-v6-staging.maltedlabel64.chatgpt.site/guest) · [Health](https://piik-v6-staging.maltedlabel64.chatgpt.site/health)

Version 5 is public through Cloudflare-backed Sites. This is separate from the founder's Pages project. The existing website, DNS, mail and main branch remain unchanged.

## What is connected

The Worker serves V6 public pages, market forms, calculators and Studio. Its server-side capability connects the guest inbox and provider checks to the Supabase Edge Function. Never publish the capability or Supabase credentials. The Worker has no customer signup or access to customer accounts. Inventory remains empty and the search bundle contains no live database feed. The original Express application provides customer workflows after release gates pass.

Public staging uses sample names and topics only. A secure, random HttpOnly cookie addresses a private inbox without registration. Supabase stores the digest, sample selections, timestamp and any operator reply. Only the operator can write replies in the protected database. Browser access ends within 24 hours, and the next submission removes expired messages. Delete enquiry removes it immediately. No personal email, telephone number, free text, customer account or real advertisement is required. Keep replies non-sensitive.

For cleared markets the Express application offers guests a name, validated email or international phone, message and consent on native property and professional pages. Turnstile, an origin check, a honeypot, quotas and duplicate controls protect submission. The database selects the advertiser from the live post. The private CRM records contact as unverified. The cleanup job removes expired leads. Enquiries cannot link to accounts or assert control of a contact method.

On the health page, `configuration_required` indicates an outstanding provider setting. All three flags below must be true. An `ok` response only confirms the checks in this table. The staging Worker always reports `accounts: false`. It cannot authorise marketplace writes. A 503 requires an operator to verify the connection before interpreting provider settings.

| Health result | Required setting |
| --- | --- |
| directSignupClosed | Allow new users to sign up is off. |
| emailOnly | Email/password is enabled. Anonymous, phone, social, SAML and passkey entry are off. |
| privateBucket | piik-photos is private, limited to 350,000 bytes and accepts only image/webp. |

The Express runtime checks both services before account use and caches the outcome for up to 60 seconds. Queued uploads recheck bucket settings individually. If the bucket becomes public they stop, while removal attempts still run. Investigate any accidental exposure separately.

The dedicated [piik-platform project](https://supabase.com/dashboard/project/ehlbybsszulxwocpcnjj) in PIIK Free, Ireland, has six application migrations with checksums plus hosted media and staging mail support. Do not replay the bootstrap or re-create the project. All 28 PIIK tables have RLS. No direct anonymous or authenticated schema access is granted. The runtime role has no password or login yet. All three markets are inactive. Disable direct Supabase registration before opening any account flow.

PostgreSQL is authoritative for image permissions, transactional exports and the existing storage quota. The server mirrors compressed WebP to the private piik-photos bucket using an outbox in the same transaction. A cascading deletion queues removal. The worker uses row locks, upserts, retry delays and a ten-attempt stop. Never serve a bucket URL as a substitute for an authorised image request. Monitor the queue with a trusted connection, including before closing the runtime or confirming erasure. The mirror increases storage and network consumption. Keep the original 180 MB image budget and pause uploads before provider quotas. The process must be awake for retries.

```sql
select remove, count(*), max(attempts), min(due) from piik.media_queue group by remove;
-- After correcting a delivery problem, retry failed jobs only.
update piik.media_queue set attempts=0,due=now() where attempts>=10;
```

## One owner checklist

1. **Lock down Auth first.** Open [Authentication settings](https://supabase.com/dashboard/project/ehlbybsszulxwocpcnjj/auth/providers) and choose Sign In / Providers. Turn off Allow new users to sign up, anonymous sign-ins, manual linking, phone, SAML, passkeys and third-party providers. Keep email/password enabled. Save. The provider settings check showed direct signup was still enabled. The connector cannot edit this toggle. PIIK provisions aliases through Admin Auth after its own controls. No trigger was installed on the managed users table. Keep only approved public schemas exposed in Data API. Do not expose piik, piik_history, auth or storage.
2. **Select the server and secure connections.** Keep the public staging Site for review. For a complete signed-in deployment grant access to a private Node 24 runtime with a genuinely free commercial plan, no auto-billing, TLS egress to PostgreSQL and approved mail connectivity. A free Cloudflare Worker alone cannot host this Express build. Never expose local Docker, Mailpit or a development server. Use the provider's secret manager for all credentials. No tokens, passwords, service keys or private evidence in Git, chat or build logs. Do not add a payment method. If outbound SMTP or free commercial hosting is unavailable, keep accounts closed.
3. **Authorise Cloudflare and mail.** Use the setup steps below after confirming the exact HTTPS application hostname. Cloudflare credentials are not needed to review the managed Site. Use an approved existing transactional sender or a dedicated restricted SMTP credential if allowed at no extra charge. Keep the business mailbox, domain verification records and existing mail routing unchanged. The owner must approve any real test recipient and delivery. Do not enable marketing. Test confirmation, recovery, expiry, replay, bounce handling, sender alignment, provider quotas and real Turnstile success and rejection before setting MAIL_TESTED=yes and BOT_TESTED=yes.
4. **Approve markets and rights.** Confirm operator identity, contact details, lawful operation and registration requirements per country, processor agreements and transfers to Ireland, privacy, retention, deletion, consent, takedowns, moderation capability and approved terms. Have native speakers review translated labels before broad release. Approve permission records or use direct authorised submissions only. No property permissions were supplied. No seed listings were inserted. The site can remain empty without delaying private QA.
5. **Release separately.** Run the isolated tests and a hosted restore rehearsal, verify backups and post-deletion cleanup including Auth and Storage, monitor service and quota failures and confirm administrator MFA. Update approved policy versions and gates, then activate only cleared markets as described in the operations guide. Preserve the main branch and all DNS and mail records until a separately approved cutover. A private staging URL does not constitute clearance to replace V5.

## Secure provisioning

### Supabase and application host

Use Supabase Connect to obtain the project's direct PostgreSQL or session pooler connection settings. From an authorised private machine use psql with TLS hostname verification, the Supabase root certificate where required and a prompted administrator password. Confirm the project before changing the login. In that session run the following once, entering a high-entropy password from a password manager at the hidden prompts. Do not put a raw password in SQL history.

```text
\password piik_runtime
ALTER ROLE piik_runtime LOGIN NOINHERIT;
```

Configure DATABASE_URL for piik_runtime only. Use db.ehlbybsszulxwocpcnjj.supabase.co with the direct username or the project's pooler host with username piik_runtime.ehlbybsszulxwocpcnjj. Percent-encode credentials. Omit connection query parameters and never disable certificate checks. If needed set NODE_EXTRA_CA_CERTS to the verified provider certificate file. Never give the web process a privileged migration login. AUTH_URL is https://ehlbybsszulxwocpcnjj.supabase.co/auth/v1. AUTH_KEY is the compatible server-only legacy service_role JWT from API Keys, used for Admin Auth and private Storage. Never put that key in browser code, the Worker, a public environment variable or a PR.

Use an exact private HTTPS ORIGIN without a trailing slash. STAGE=public, PUBLIC_RELEASE=no and empty LEGAL_RELEASE keep publication gated. Configure SMTP_HOST, SMTP_PORT (465 TLS or 587 STARTTLS), SMTP_USER, SMTP_PASS and an authorised SMTP_FROM if the login differs from the email. The app sends the challenge itself. GoTrue never needs to mail the internal login alias. Run `node hosted/preflight.mjs` with server secrets injected. It checks the runtime login, role separation, queue, Auth settings, Storage, TLS SMTP login and rejection of a deliberately invalid Turnstile response. It sends no email. A pass cannot certify real delivery or a successful browser challenge.

### Cloudflare

Use [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) on Free. Add a managed widget for the exact application hostname with pre-clearance off. Store the site key and secret as TURNSTILE_KEY and TURNSTILE_SECRET in the server secret manager. The site key is public. The secret stays server-side. Server verification is bound to hostname and form action. Do not add piikkenya.com to Cloudflare, change nameservers or turn on Email Routing.

Alternatively, use a short-lived API token with **Account → Turnstile → Edit** restricted to the PIIK account. On the trusted operator machine inject CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and ORIGIN via the secret manager, then run `node hosted/cloudflare.mjs`. This creates or reuses one hostname-specific managed widget, refuses to overwrite an existing local secret file and writes only .private/turnstile.env with owner-only permissions. Import it privately, remove the temporary file and revoke the token. The setup token is never a runtime credential.

For an optional separate staging copy in the founder account, verify Workers Free and the existing workers.dev subdomain, no paid add-ons, no billing change and an unused Worker name piik-v6-private. Authorise the official Wrangler CLI on a trusted machine with a scoped Account → Workers Scripts → Edit token for this account only and CLOUDFLARE_ACCOUNT_ID via secret injection. Never grant DNS or mail permissions. Do not deploy over a pre-existing Worker. The following uses Bash and a clean checkout of the V6 branch. Replace YOUR_SUBDOMAIN with the assigned workers.dev subdomain.

```sh
npm ci --no-fund --no-audit
export WRANGLER_SEND_METRICS=false
export PREVIEW_ORIGIN=https://piik-v6-private.YOUR_SUBDOMAIN.workers.dev
node hosted/build.mjs
node hosted/qa.mjs
npx --yes wrangler@4.177.0 deploy --dry-run
npx --yes wrangler@4.177.0 deploy
npx --yes wrangler@4.177.0 secret put STAGING_PASSWORD
```

Use a new random 40+ character ASCII password at the hidden prompt, stored privately. The owner wrapper returns 503 until the secret is configured, then requires HTTPS Basic authentication with username piik. It never accepts marketplace writes. The managed Site's status secret cannot be retrieved. A separate copy will return 503 on /health unless separately paired with a dedicated Edge check. Keep this optional copy off if unnecessary.

### Rebuild and rollback

The managed Worker bundle uses hosted/build.mjs and hosted/worker.mjs. Always run the builder from the repository root with PREVIEW_ORIGIN set to the staging URL. Its child process receives only the selected origin, port and PATH. QA requires Python, Chromium, Playwright and Node 24. Package only the generated server/index.js under dist and the hosting manifest for the staging Site. Only publish the sanitised bundle. Revert to a previous safe Site version on a deployment defect. For the standalone Workers copy remove STAGING_PASSWORD to immediately stop access.

For a clean dedicated project only, hosted/bootstrap.mjs emits the baseline from the existing SQL files and hosted/private.sql adds the private bucket and queue. Review the provider-specific helper grants first. hosted/roles.sql tests a private draft and its upload and cascade within a rolled-back transaction. Include hosted/inbox.ts with hosted/status.ts and market/provider-policy.mjs. The deployed piik-status Edge function uses the provider's built-in environment and its own high-entropy capability check. To rotate access generate a random 32-byte value in a private secret manager, place only its lowercase SHA-256 hex digest in the STATUS_SHA256 placeholder in hosted/status.ts and redeploy the function including market/provider-policy.mjs at its current relative path with its internal check and gateway JWT verification off. Set the matching raw value as the encrypted PIIK_STATUS Site secret and redeploy. Never ship the separate smoke test handler with the permanent function. A removed or mismatched capability must return 404 on the function and 503 on the staging health page.

Rollback for the application remains in [V6 operations](v6-operations.md). Suspend market writes and allow pending deletions to drain before stopping the process. Keep database migrations and customer records intact. Check the public website and business mail independently before any future DNS approval.
