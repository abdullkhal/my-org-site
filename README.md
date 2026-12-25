# PIIK V6

**25 December hosted update** — [Private staging, provider configuration and remaining owner actions](docs/v6-hosted.md). The hosted guide supersedes the earlier deployment status and setup steps for piik-platform.

The Node service in [market](market) provides the marketplace, private CRM, Marketing Studio, local worksheets and editorial services. The original static publication remains available in the repository for rollback. Use the application server to see V6.

## Run

Node 24 and Docker Compose v2 are required for the isolated full stack.

```sh
npm ci --no-fund --no-audit
npm run dev
```

Open http://127.0.0.1:3000 inside the computer. Mailpit captures test email on http://127.0.0.1:8025. Use fictitious .test addresses. All local credentials are generated, ignored by Git and separate from disposable QA. Stop the web server with Ctrl+C. Keep volumes when stopping the services with `docker compose --env-file .env.local -p piik_local stop`.

With only Node dependencies installed and external secrets absent, `npm start` serves the fail-closed information and tools build. Never expose the staging containers or serve the repository root over HTTP. The original V5 static tests must run from a clean code-only archive.

## Validate and operate

- [Founder operations, release and rollback](docs/v6-operations.md)
- [Coverage, known gaps and reproducible tests](docs/v6-qa.md)
- [Costs, limits and licences](docs/zero-cost.md)
- [Sources and permission workflow](docs/v6-sources.md)
- [Configuration without secrets](.env.example)
- [Ordered migrations](market/sql)

Run `npm run verify` on a disposable QA setup. It resets only the test application tables, runs real services, browser tests, internal link checks and the encrypted restore exercise. It requires Python 3, Chromium, GnuPG, OpenSSL, curl, Docker and Bash. Set PIIK_CHROMIUM for a non-default executable. Keep production credentials out of local shells and CI. QA recordings belong outside Git.

Continue editing the original editorial templates in site/ and reviewed JSON in data/. Regenerate the static inputs with `python3 scripts/build-site.py` and the register with `python3 scripts/render-source-review.py`. Retain both inputs and generated pages. See [editorial operations](docs/editorial-operations.md) and [V5 contracts](docs/v5.md). Historic deployment instructions in older documents do not activate V6.
