# V6 validation record

## Current hosted release · 25 December 2026 UTC

[Public staging](https://piik-v6-staging.maltedlabel64.chatgpt.site) · [Hosted HTTP and Chrome results](https://github.com/abdullkhal/my-org-site/actions/runs/51757835895/job/160005724298) · [Site regression checks](https://github.com/abdullkhal/my-org-site/actions/runs/51757835807) · [Operations](v6-hosted.md)

The managed Site serves version 6. Supabase piik-market v3 handles marketplace routes and piik-status v7 is read-only. The custom domain awaits verification. Customer data collection is closed.

| Scope | Evidence |
| --- | --- |
| Hosted URL | Sign In, Create Account and List Property visible at mobile and desktop widths. Five public routes served by the backend, anonymous dashboard redirected to sign-in. All eight tested POST paths and a cross-origin guest POST returned 403. Assistant filters, external attribution, local draft export and reopen for all three forms with no uploads, Kiswahili discovery, currency, PNG and PDF passed. |
| Supabase Free Ireland | Eight checksummed application migrations. RLS on 29 of 29 application tables. Zero Auth users, accounts, posts, guest requests and enabled markets. Hourly retention job active and SQL rehearsed in a rolled-back transaction. Old sample inbox writes revoked. Temporary Auth hold rejected a synthetic insert and removal was rehearsed with rollback. Provider signup toggle still requires restricted dashboard access. |
| Isolated integration | 28 tests passed. The Fetch adapter exercised signup, login, sessions, dashboard, WebP, captured email confirmation, moderation submission and deletion. Guest requests, advertiser enquiries, access control, contact validation, throttling, expiry and cleanup passed. Adapter and provider tests passed again after the latest origin restriction. |
| QA | 20 axe scans and 120 layout checks found no violations or overflow. Local crawls covered 182 and 158 URLs. Encrypted backup restore matched. Generated Worker crawl covered 154 URLs and 152 fragments with zero issues. |
| Still closed | No live email or Turnstile success test, real customer registration, real listing delivery, domain cutover or legal approval. Provider health confirms email-only Auth and private Storage. The Auth toggle keeps status at configuration_required even with the database hold. |

## Historical version 5 checks · superseded

Resumed from b27a94e on piik-v6-marketplace. [Staging and release checklist](v6-hosted.md). The earlier 24 December evidence follows for comparison.

| Environment | Verified outcome |
| --- | --- |
| Supabase Free, eu-west-1 | Six migration hashes, 28 of 28 PIIK tables under RLS, private WebP bucket limited to 350,000 bytes, zero enabled markets. Runtime has no direct login. Browser roles lack schema access, content role lacks account reads, gateway lacks message reads. One informational security advisory on piik.limits, deliberately closed to all direct users and reached by a restricted throttle function. |
| Hosted service tests | Ephemeral alias via Admin Auth, password login, WebP upsert, authenticated private read denial, byte comparison, removal and user deletion passed. A separate transaction created a synthetic private draft, verified the outbox and cascade and rolled back. Final counts of users, accounts, posts, queued changes and objects were all zero. Temporary HTTP extension and test handler removed. Auth public registration still requires a dashboard change. |
| Public staging | [Hosted acceptance job](https://github.com/abdullkhal/my-org-site/actions/runs/51706592466/job/159840354178) passed on version 5. Real HTTP and Chrome requests reached staging. The health endpoint returned configuration_required. Mobile Kiswahili search, USD conversion, PNG and PDF downloads, synthetic inbox submission, persistence across reload, isolation between clients, duplicate rejection, origin denial, missing fields and deletion passed. No live signup or real advertiser delivery was tested. |
| Local npm run verify | 26 tests passed, zero failures or skips. Includes email-only authentication, strict private bucket validation and erasure when uploads are blocked. 20 axe scans and 120 layout checks with no detected violations or overflow. Both crawls passed with 165 and 132 URLs. Mailpit, account flows, QR, media, MFA, permissions, export, archive, recovery, deletion and encrypted restore passed. npm audit reported zero known vulnerabilities. |
| Worker artifact | 133 URLs and 133 fragments passed. Three translated market searches at 24 total viewport checks. Security headers, assets, disabled write paths, caption fallback, review before use and language labels passed. Model input redaction, invalid output and five-use cap tested with a stub. No real on-device model availability or native speaker review asserted. |
| Founder Cloudflare path | Wrangler 4.177.0 dry run produced 2,198.83 KiB gzip. Local workerd returned 401 for absent and wrong passwords, 200 for authorised home, Studio, image and PDF library, 404 for dashboard and 503 for unpaired health. Widget provisioning, SMTP options and Turnstile rejection tests use local fixtures. No founder Cloudflare token or real mailbox was used. |

No paid inference, real customer processing, verified advertiser feed, hosted backup restoration, stress test or legal clearance. The live marketing site and mail records were not changed. The prior QA report below covers the original development baseline.

## Prior validation

24 December 2026 UTC · Application revision `f7e5859` · Branch `piik-v6-marketplace` · Private synthetic deployment only

## Baseline and design decisions

The starting checkout was `9ac2d2b`, behind origin/main. The development branch was fast-forwarded to the clean V5 main revision `c79bbd3`. A Git bundle of that revision was created and verified in the workspace. The separate project-003 work was inspected without merging its divergent build scripts. Its two-item RSS feed was retained. No AGENTS.md applied on main. The live domain could not be independently compared because the network proxy returned 403 on CONNECT, including on retry. The previous source and validation workflows exist. Their production smoke targets main. The new branch leaves CNAME unchanged.

V5 had seven working worksheets, the register and professional role finder, editorial pages, guided checks, a dated catalogue, zero directory profiles, seven disabled monitoring candidates and no operating marketplace backend. Public HTML remains an independent rollback input. The V6 service wraps it, provides a new homepage, replaces old policy and about routes, preserves useful anchors and uses server-rendered forms and PostgreSQL for all account state.

The stack is one Node 24 Express process and PostgreSQL plus managed-auth-compatible Supabase Auth. Application sessions are opaque 12-hour HttpOnly cookies stored as hashes, Secure and host-only outside loopback. All writes check Origin. HTML escapes dynamic strings. Password handling is delegated to GoTrue. Identity and business transactions assume different database roles with transaction-local settings. The runtime login is non-inheriting, non-superuser and has no bypass-RLS attribute. The server is trusted to assign identity and staff context. Never provide its connection string to a client or expose arbitrary SQL/RPC access. Database owners and the trusted backend remain privileged. PostgreSQL stores re-encoded images under the same row policies as posts, avoiding public object buckets and orphaned signed links.

## Executed here

| Check | Outcome | What it establishes |
| --- | --- | --- |
| V6 integration suite against two isolated Docker stacks | 17 passed, 0 failed, 0 skipped | Supabase signup, separate mailbox proof, duplicate rejection, session binding and sign-out, code delivery to Mailpit, password reset, admin MFA and replay rejection, revocation, draft privacy, file signature and size checks, EXIF removal, edits, review, expiry, deletion, aliases, commercial calculations, customer routing, work notes, offers, team separation, reports, blocks, import rights, withdrawal, quota races and restricted access. |
| Database inspection | Passed | RLS enabled on every application table. Authentication role cannot read conversations. Application role cannot read the account directory. Direct runtime login lacks schema usage until role assumption. |
| Chromium V6 | One full scenario passed, 0 failures | Signup via keyboard and forms, real local mail code, listing creation and upload, submission, private draft QR suppression, owned page export, genuine QR decode to the exact public route. The browser fixture is promoted by isolated SQL. The separate integration suite exercises approval through the protected moderator endpoint. |
| Accessibility and layout | 20 axe scans, 0 detected tagged violations. 120 page-width checks, 0 overflows. | WCAG A/AA tags through 2.2 on selected pages at narrow width. Responsive checks at 320, 360, 390, 768, 1024 and 1440. Reduced motion, skip focus, country switch and a Chromium visual viewport scale of 2 also exercised. This does not certify accessibility or every browser. |
| Local Studio and preferences | Passed | A mobile 1080 × 1920 PNG, single-page PDF and desktop 1080 × 1080 QR poster downloaded. Anonymous file handling produced no uploads. Same-origin browser blob reads were distinguished from network requests. Allow and decline preferences persisted correctly. |
| Rendered link crawl | Private QA 165 URLs and 164 fragments, information-only 133 URLs and 133 fragments, zero problems in each | Crawled local URLs and anchors with a screen for selected obsolete development copy. External endpoints remain unverified. |
| Source and legacy checks | 14 Python tests, 0 failures. 31 generated pages, source review, catalogue, sitemap and 34-page internal link validation passed. | Includes strict CBK record chronology, units, threshold, stale output and monitor failure behaviour. No live publication. |
| Original V5 test suites | 475 checks passed across seven suites | Publication 115, imagery 50, Phase 2 113, review links 18, official hub 52, integration preparation 37, worksheets 90. Historical Formspree checks use test doubles. They do not establish live delivery. |
| V5 worksheets under the V6 server | 90 checks passed | Zero-interest loan 1,200,000 over 12 months returns 100,000 per month. Yield 25,000 monthly on 5,000,000 is 6%. The known commercial example gives 185,000. Blank goodwill remains unknown. One hectare converts to 10,000 m². File round trip, print and offline behaviour checked. |
| Mobile lab | One 390 px Chromium run per mode with 150 ms latency, 200,000 B/s down and 80,000 B/s up | LCP 1.244 s and CLS 0.0047 private. LCP 1.144 s and CLS 0.0050 information-only. Approximately 444 KB subresource transfer in this run. No field data or INP claim. |
| Clean production installation | Passed | Extracted Git archive, installed locked runtime dependencies without dev packages and started `npm start`. Healthy with accounts false. Same 132-page/asset checks and fragment crawl passed. |
| Dependency and backup checks | npm audit found 0 known findings. Encrypted restore passed. | PostgreSQL custom dump, AES-256 GnuPG encryption and restore to a fresh empty database matched Auth and application counts, 5 migration records, 73,206 photo bytes and 35 policies. This was a local synthetic restore with existing cluster roles. Hosted Auth restore, container CVEs and an independent penetration audit were not verified. |

The first HTTP test expected a 401 on a browser redirect. It now verifies the sign-in destination. Browser testing then detected a genuine null Origin on same-site POST under an overly restrictive referrer policy. The fixed policy preserves same-origin submissions and protects external referrers. A split mobile tab, legacy logo style conflict and outdated sources anchor were corrected before the final runs.

## Coverage and outstanding work

| Area | Available in private staging | Still limited or gated |
| --- | --- | --- |
| Discovery | KE, ET, SO selectors, aliases, country, currency, period, category, price, amenity, size and bedroom filters, pagination, compare up to four, favourites and saved searches. | Initial city list and English copy only. No verified location-specific price feed, translated interface or automatic exchange rates. |
| Accounts and teams | Immediate access, versioned consent, independent mailbox check, role selection, password and profile changes, revoke all, data export and deletion, invitation secrets bound to confirmed email, owner transfer and removal. | Hosted SMTP, Turnstile, identity-provider disaster recovery and processor controls require real provider verification. Recovery is restricted to confirmed mailboxes. No social sign-in, direct address reassignment or account merging. Resolve conflicting unconfirmed registrations under human review. |
| Listings and verification | Photos, ordering, declarations, drafts, publication review, changes, renewal, pause, sold/let, removal, portfolio/profile slugs, check request and dated scoped outcomes. First publications are reviewed, with repeat eligible listing sampling. | Evidence is a private reference, not document collection. No automatic claims, transfers of external listings, certification or statutory verification. Scope checks need an independent reviewer. |
| Requests, CRM, community | Private linked offers, fit and cost comparison, shortlists, interest decisions, conversations and unread counts, stages, manual leads, CSV sanitisation, notes, reminders and appointments, agency assignment, discussion moderation, appeals and mutual blocking. | Offers require a matching published listing. No standalone bid flow, automatic broadcasts, provider calendar sync or email alerts. Agency-wide membership provides shared access inside an agency. No per-department silos. |
| Studio and public information | Browser-local photo and logo, layouts, branding, status images, caption, PDF, cards, QR, catalogue print, V5 tools plus investment, cash flow, ownership comparison, off-plan, renovation, conversion, approval checklists, Weekly, Watch, RSS and policy hub. | Native share availability depends on device. No external share was sent. No paid or hosted AI, automated translations or unsourced financial assumptions. |
| Operations | Moderation and evidence queues, reporting, appeals, source permissions, suspension, audit, cleanup on demand, entitlement caps, database and image usage, submission and reply counts. | No general analytics third party, cohort or referral attribution. No end-to-end legal approval, regional regulator confirmation, hosted observability, always-on schedule or production mail tests. No public activation. |

## Reproduce

Run `npm run verify` on a disposable Docker-capable computer with Chromium. Run `npm run lab` with both local 3000 and information-only 3200 online. The legacy browser scripts in tests/ require the original static inputs. For their separate test use a fresh isolated code-only Git archive with no environment files, test reports or database contents. Never point a static server at a working checkout containing secrets.

```sh
python3 scripts/build-site.py --check
python3 scripts/render-source-review.py --check
python3 scripts/check-links.py
python3 -m unittest discover -s tests -p 'test_*.py'
npm audit
git diff --check c79bbd3
```

Repeat hosted delivery, market isolation, restore, quota degradation and rollback under actual free account settings before enabling customers. Fail any release with open critical or high findings.
