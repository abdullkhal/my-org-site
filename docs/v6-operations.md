# PIIK V6 | Operations and release

**25 December hosted update** — [Private staging, provider configuration and remaining owner actions](v6-hosted.md). The hosted guide supersedes the earlier deployment status and setup steps for piik-platform.

24 December 2026 · Development branch `piik-v6-marketplace` · Rollback base `c79bbd3480ad8fcf52785292fd6b46bddfa761a3`

## What is running

V6 runs privately on the Cloud computer. The existing V5 GitHub Pages release, piikkenya.com and its Namecheap mail configuration are unchanged. Use only fictitious data in the private environment. No public account, external delivery, approved property inventory or legal sign-off is implied.

| Mode | Start from the project directory | Address inside the computer |
| --- | --- | --- |
| Private staging with PostgreSQL, Supabase Auth and Mailpit | `npm run dev` | http://127.0.0.1:3000 |
| Private test inbox | Starts with staging | http://127.0.0.1:8025 |
| Account-free information and local tools | `PORT=3200 ORIGIN=http://127.0.0.1:3200 npm start` with no credentials | http://127.0.0.1:3200 |
| Isolated disposable QA | `npm run verify` | Uses ports 3100, 3200, 5540, 10100, 1125 and 8125. Stop other listeners on those ports first. |

For a clean installation use Node 24, npm, Docker Compose v2 and a Linux terminal. Verification also uses Python 3, Chromium, GnuPG, curl and OpenSSL. Use a separate private directory for this checkout. **Do not serve the checkout with a general static file server.** It contains ignored secrets after local setup.

```sh
cd /workspace/my-org-site
export npm_config_cache=/workspace/.npm
npm ci --no-fund --no-audit
npm run dev
```

Local credentials are generated automatically, with separate ignored `.env.local` and `.env.test` files, permissions 0600 and independent Docker volumes. Keep each environment file paired with its own volume. After sleep, restart Docker if necessary and run `npm run dev`. Use the Cloud computer browser or a private SSH tunnel for ports 3000 and 8025, keeping the local browser address exactly `http://127.0.0.1:3000`. The Cloud configuration provides SSH only. Do not expose Mailpit, Auth, Docker or Postgres publicly. Mailpit stores every test code. The application restricts local registrations to .test addresses.

## Try the main journey

1. Open Sign in → Create free account. Use an invented name, a unique .test address and a test-only password of at least 12 characters. Signup immediately opens Dashboard. Create a draft before confirming email.
2. In Account choose Send confirmation code. Copy the code from the private test inbox into that same signed-in session. Confirmation enables recovery, public submissions, conversations and agency access. An unconfirmed address cannot receive a recovery code.
3. Under List property free, choose the country, transaction and property category. Enter real figures only when known. Use zero only for a confirmed zero cost. In a test use synthetic details and an authorised test image. Save, upload and use Move first to order photos. Submit for review.
4. A separate moderator approves through Control centre. Use a second browser profile as a seeker. Search, open the page and send a private enquiry. The advertiser can reply under Inbox and add a note, viewing and pipeline status in CRM. Agency members share the workspace they join. Do not place confidential information in shared notes.
5. A seeker can post a request, then a matching advertiser can propose a published property. In Offers compare availability and costs and shortlist, accept or decline. An acceptance records interest only. No payment or reservation happens.
6. Use Marketing Studio for local poster downloads. A QR code appears for an eligible published page. Review captions, rates and public contact details before sharing. Private drafts can be exported by the advertiser but receive no public URL.

## Founder and moderator

Create a separate confirmed operator account. Enrol one operator at a time from a private interactive terminal with `npm run admin -- operator@example.test` in local staging. The printed authenticator URI is secret. Import it privately into a TOTP app, clear terminal history and sign in again with the current six-digit code. Enrolment revokes old sessions. Never use a shared moderator login. For hosted use, run the CLI from a private operator machine with the migration connection in its environment and STAGE=public. Keep application and database recovery access under founder control. Enrol a second trusted operator before launch. Lost MFA requires independent identity review and a database administrator to revoke sessions, disable the old factor and repeat enrolment. Password recovery alone does not bypass MFA.

- **Daily** — Check Control centre for new submissions, duplicate warnings, reports, appeals, expired items, outstanding evidence and failed cleanup. The queue lists up to 60 items per status. Resolve older cases first. Review the exact revision, photos and publishing rights. Insert a reason for each decision. Suspensions revoke sessions. Remove dangerous content promptly, preserve the minimum necessary evidence privately and arrange human review before restoring it. Use Reopen followed by Approve for an eligible previously reviewed submission.
- **Evidence** — Confirm the issuer independently. Check both the date of a register and current standing. A Kenyan agency entry in an EARB publication is dated evidence only. Record the precise scope, reference, finding, reason and review expiry. Decline inconclusive claims. No identity-document uploads. Answer corrections without disclosing other parties’ information. Evidence expires out of the public projection.
- **Privacy and appeals** — Reports and data requests appear in the queue. Verify control independently, check applicable deadlines and authorise any exception to erasure. Users can export their own records and delete their account in Account. Ownership of a team must be transferred or the team closed first. Reconcile retained moderation cases, external provider identities, mail and backups separately. Apply erasures before using restored data.
- **Weekly** — Check real submissions, response counts, expiring listings, quota warning and provider dashboards. Check that cleanup ran after signed-in use. Check official monitoring Actions and editorial review dates manually after missed runs. For suspected abuse disable the relevant market or community gate, review logs and rotate affected secrets. Do not inspect private conversations as routine moderation.
- **Capacity** — At 300 MB of database use or 80% of image capacity review retention and halt growth before the hard stops. Check egress directly in the provider dashboard. Rehearse an encrypted restore before changes and periodically after launch.

## Technical release procedure

The Node app is the only web entry point. Its static allowlist excludes migrations, private files, research and QA. V5 pages remain in the repository to preserve the independent rollback release. V6 renders the relevant page bodies inside the new navigation and footer, replaces stale status wording, serves revised policy routes and redirects `/credits.html` to the source library. Do not point GitHub Pages at V6.

1. Confirm the owner-controlled hosting plan and non-billable quota behaviour against [zero-cost.md](zero-cost.md). The optional `render.yaml` blueprint is for the **information-only** service. Use a fresh empty environment, Free instance, no paid add-ons, automatic deploys off, approved region and a provider HTTPS origin. Select the reviewed branch and record its exact SHA. Build with `npm ci --omit=dev --no-fund --no-audit` and start with `npm start`. Enter only STAGE=public, ORIGIN set to the exact URL without a trailing slash and PUBLIC_RELEASE=no. Keep credentials absent. Check `/health` reports accounts false, smoke-test the guides, Studio and filters, and check `/join` refuses data. Do not proceed if a card, paid build or auto-overage is required.
2. For a separate private hosted test, use a fresh founder-owned Supabase Free project, approved region and HTTPS access. Use database TLS with certificate validation. Keep the `piik`, `piik_history` and `auth` schemas out of exposed Data API schemas. Turn off public Auth signup, anonymous identities, social linking and phone auth. The server provisions an internal random login alias with email_confirm=true via the Admin API. The real email lives separately. Supabase confirmation never authorises public actions here.
3. In a private migration environment only, set MIGRATION_URL to the direct privileged PostgreSQL connection and APP_PASS to a new random 64-character hexadecimal secret. Run `npm run migrate`. Ensure the provider permits role creation and membership. Migrations run under an advisory lock with checksum records. Never use the migration account as the web account. Verify the chosen connection supports SET LOCAL ROLE and RLS. Configure the web process with DATABASE_URL as piik_runtime, AUTH_URL ending in /auth/v1 and a server-only compatible service-role JWT as AUTH_KEY. Leave APP_PASS and MIGRATION_URL out of web settings. Rehearse the operator CLI without exposing secrets to logs or Git.
4. Configure the approved SMTP route in the web process only. Use TLS on 465 or STARTTLS on 587, SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. Verify the host permits that port and mailbox terms allow transactional traffic. Test confirmation, recovery, bounces, SPF/DKIM alignment and delivery using authorised recipients. The preferred candidate host may block SMTP. If it does, keep account activation closed. Configure TURNSTILE_KEY and TURNSTILE_SECRET for that origin and validate the callback hostname. TRUST_ONE_PROXY=yes is appropriate only behind exactly one trusted proxy that replaces client forwarding headers.
5. Replace draft terms with the approved identity, jurisdictions, retention and processors, update the policy version in `market/core.mjs` and collect new consent before any public activation. Set MAIL_TESTED=yes and LEGAL_RELEASE to the approved version only when true. Confirm RLS, quota denial, data deletion, recovery and routing against the actual hosted service. Public activation also needs a database change per cleared market. Example for Kenya after approval only, `UPDATE piik.markets SET active=true, community=false WHERE code='KE'`. Turn community on separately after assigning coverage. Run the release tests on a synthetic **isolated** stack. Never run the destructive test reset against a hosted project.
6. Before any approved cutover capture existing web records, TTLs, nameservers and all mail records privately. Validate provider HTTPS on its own URL and check the rollback endpoint. Change only the authorised web records to the exact provider targets. Preserve CNAME in this checkout and every MX, SPF, DKIM, DMARC and mail host record. No nameserver transfer is required by this design. Set ORIGIN to https://piikkenya.com and enable PUBLIC_RELEASE=yes only after clearance. Verify the main pages, security headers, sitemap, incoming and outgoing mail and contact support. No purchase or DNS mutation was performed here.

### Stop and restore

Disable a market by setting active and community false in `piik.markets`. Removing LEGAL_RELEASE closes accounts across the deployment. For a failed rollout return traffic to the captured V5 web records and restore the prior application revision. Leave customer tables intact and reconcile any writes. Never rewrite main history or automatically roll a database backwards. The baseline Git bundle contains code only.

For local QA, `bash market/test/restore.sh` creates an encrypted temporary dump of auth, piik and piik_history, restores it into a new database and checks counts, image bytes and policies. It removes the temporary restore database and key. For real backups use an encrypted, access-controlled directory outside the checkout and a separate trusted recovery key. A private operator can use the following with a protected libpq service file and a validated GPG recipient. Use a fresh destination with matching roles and a compatible Auth version for each rehearsal.

```sh
set -euo pipefail
umask 077
pg_dump --dbname=service=piik_backup -Fc -n piik -n piik_history | gpg --encrypt --recipient "$RECOVERY_FINGERPRINT" --output "$VAULT/piik-$STAMP.dump.gpg"
gpg --decrypt "$VAULT/piik-$STAMP.dump.gpg" | pg_restore --exit-on-error --dbname=service=piik_rehearsal
```

Hosted Auth backup and restoration must use the provider-supported process and preserve the Auth UUID mapping. The application dump alone cannot restore passwords. Invalidate restored sessions and outstanding codes, check identity consistency, revoke stale memberships, verify RLS and sample media, then repeat the private routing test. If the free plan cannot support an appropriate independent recovery path, keep personal data closed.
