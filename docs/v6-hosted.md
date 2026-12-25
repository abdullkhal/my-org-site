# PIIK V6 hosted operations

[Public staging](https://piik-v6-staging.maltedlabel64.chatgpt.site) · [PIIK Assistant](https://piik-v6-staging.maltedlabel64.chatgpt.site/assistant) · [Health](https://piik-v6-staging.maltedlabel64.chatgpt.site/health)

## Running configuration

The managed Cloudflare-backed Site serves the V6 Worker. Its deployment is separate from the founder’s Cloudflare Pages setup. Keep the existing website, DNS, business email and GitHub main intact during domain validation. The intended operator is an individual trading under PIIK, subject to legal review. The public contact is info@piikkenya.com.

Sign In and Create Account show availability. List Property, Guest enquiry and Request a property can save and reopen local drafts. The assistant applies local search rules. External destinations are attributed and receive no prompt. No inventory has been authorised. Public staging accepts no marketplace writes. The former sample inbox is retired and its table grants have been revoked.

The Worker calls the Supabase Edge function `piik-market` over HTTPS. It uses the V6 application routes with scoped database roles, Admin Auth, private media and a server-managed session. The Worker accepts writes only on https://piikkenya.com with the release switch enabled, a matching browser origin and valid request format. The Edge application independently checks release settings and origin. Staging aliases stay closed.

The dedicated [Ireland project](https://supabase.com/dashboard/project/ehlbybsszulxwocpcnjj) has eight checksummed application migrations. All 29 PIIK tables use RLS. Browser roles have no access to the application schema. The Edge service uses the provider’s internal database connection and switches roles inside transactions. Leave piik_runtime without a login on this path. Keep piik, piik_history, auth and storage outside exposed Data API schemas. Never replay bootstrap on the deployed database.

The read-only `piik-status` function checks database access, live listing count, Auth and private Storage. The Worker reports `configuration_required` if any provider check fails and 503 if checks could not run. Its staging `accounts: false` is a fixed safety indicator. Check the actual release switches and exercise the account routes independently.

## Temporary registration hold

The provider’s direct signup setting remains open. A second protection in hosted/registration-hold.sql blocks all new Auth rows on this dedicated project, including Admin Auth provisioning. It contains no personal data and does not change existing users. The `configuration_required` status is intentional. Keep this protection until the platform setting has been corrected, legal approval is recorded and the supervised release test is ready. Disabling the dashboard toggle does not remove the database hold.

Only then, while the Worker is still closed, use an authorised, short transaction to remove the temporary hold. Never drop other triggers. The removal can be rehearsed with ROLLBACK.

```sql
begin;
set local lock_timeout='2s';
drop trigger piik_registration_hold on auth.users;
drop function piik.registration_hold();
commit;
```

## Contact and storage safeguards

Guest enquiries require a name, an email or international telephone number, explicit permission and a message. Treat contact ownership as unverified. Turnstile, a honeypot, single-use values, duplicate checks and database rate limits protect submission. The database selects the advertiser from a live post. General enquiries and property requests enter a private staff queue protected by MFA. RLS hides expired records immediately. The hourly `piik-expire-contacts` job removes expired requests, leads, related notes and expired throttle keys. Its own execution history is limited to seven days. Check failures in Supabase Cron. Do not enable collection if cleanup or erasure is unreliable.

PostgreSQL is authoritative for image permissions, transactional exports and the existing storage quota. The server mirrors compressed WebP to the private piik-photos bucket using an outbox in the same transaction. A cascading deletion queues removal. The worker uses row locks, upserts, retry delays and a ten-attempt stop. Never serve a bucket URL as a substitute for an authorised image request. Monitor the queue with a trusted connection, including before closing the runtime or confirming erasure. The mirror increases storage and network consumption. Keep the original 180 MB image budget and pause uploads before provider quotas. The Edge function attempts delivery after writes. Monitor outstanding jobs even during idle periods and drain them with the trusted runtime before confirming erasure.

```sql
select remove, count(*), max(attempts), min(due) from piik.media_queue group by remove;
-- After correcting a delivery problem, retry failed jobs only.
update piik.media_queue set attempts=0,due=now() where attempts>=10;
```

## Release controls

1. Verify the domain TXT records and certificate before traffic changes. Record current web targets for rollback and preserve all mail and verification records. Rebuild public metadata for the final origin. Smoke-test home, guides, tools, assistant and legacy links over HTTPS before and after cutover. A domain change grants no permission to collect customer data.
2. Obtain approval for the individual operator’s public identity, service address, applicable UK and Kenyan registration or licensing requirements, published terms, privacy notice, lawful bases, processor agreements, international transfers including Ireland, retention and deletion. Update the policy text and version in market/core.mjs before authorising any release. Keep unapproved markets and community features off.
3. In [Supabase Auth](https://supabase.com/dashboard/project/ehlbybsszulxwocpcnjj/auth/providers), disable direct signup, anonymous sign-ins, manual linking and alternative providers. Retain email/password only. PIIK uses its own controlled registration and Admin Auth aliases. Verify directSignupClosed, emailOnly and privateBucket on /health.
4. In Supabase’s secret manager set PIIK_ORIGIN to https://piikkenya.com and configure SMTP_HOST, SMTP_PORT=465, SMTP_USER, SMTP_PASS and SMTP_FROM for an approved dedicated sender. Supabase Edge blocks outbound ports 25 and 587. Preserve the existing mailbox. Require verified TLS, actual delivery to an approved test inbox, expiry and replay tests, bounce handling and real Turnstile success and rejection before setting MAIL_TESTED and BOT_TESTED to yes. Never send passwords or API tokens in chat.
5. After sign-off and a successful hosted recovery rehearsal, set LEGAL_RELEASE to the approved policy version. Activate only approved markets, with staff moderation and MFA ready. Set the Worker secret PIIK_LIVE to yes last. Recheck registration, recovery, dashboard isolation, listing review, protected photos, guest delivery, erasure and the closed staging alias. Remove PIIK_LIVE first on rollback. Suspend affected markets and keep erasure jobs running. Never roll back by dropping customer tables.

### Cloudflare

Use [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) on Free. Add a managed widget for the exact application hostname with pre-clearance off. Store the site key and secret as TURNSTILE_KEY and TURNSTILE_SECRET in the server secret manager. The site key is public. The secret stays server-side. Server verification is bound to hostname and form action. Do not add piikkenya.com to Cloudflare, change nameservers or turn on Email Routing.

Alternatively, use a short-lived API token with **Account → Turnstile → Edit** restricted to the PIIK account. On the trusted operator machine inject CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and ORIGIN via the secret manager, then run `node hosted/cloudflare.mjs`. This creates or reuses one hostname-specific managed widget, refuses to overwrite an existing local secret file and writes only .private/turnstile.env with owner-only permissions. Import it privately, remove the temporary file and revoke the token. The setup token is never a runtime credential.

## Rebuild and rollback

Run npm ci with Node 24. For the Worker, set PREVIEW_ORIGIN to the intended HTTPS origin, run `node hosted/build.mjs` and `node hosted/qa.mjs`. Deploy only the generated server/index.js and the Site manifest. Keep staging unindexed. Use the hosting service’s previous safe version for rollback.

Generate the Edge source array with `node hosted/package-edge.mjs`. Deploy piik-market with entry point hosted/edge.mjs. For piik-status include hosted/status.ts and market/provider-policy.mjs only. Both functions authenticate a dedicated Worker capability internally, with gateway JWT checks disabled. Use separate random 32-byte values stored in the encrypted Site secrets PIIK_MARKET and PIIK_STATUS. Inject only the corresponding lowercase SHA-256 hex digests in place of MARKET_DIGEST and STATUS_SHA256 in the deployment payload. Never log credentials, commit the payload or include smoke handlers. Verify the public URL with hosted/live.mjs and hosted/browser-live.mjs after deployment.

[Operations and recovery](v6-operations.md) cover the separate Node runtime and isolated Docker tests. The optional owner-worker wrapper is a password-protected preview. Keep development services and Mailpit private.
