# Source access and inventory register

24 December 2026 UTC. No permission evidence, advertiser feeds, native listings or reviewed business profiles were present in the supplied materials or the current main branch. The proxy denied HTTPS connections to the following candidate homepages before any page content was available. A permitted retry had the same outcome. There was no crawling beyond these checks. No advertiser was contacted.

| Market | Candidate entry point | Assessment and next permitted use |
| --- | --- | --- |
| Kenya | [Knight Frank Kenya](https://www.knightfrank.co.ke/) | Pending. Investigate original commercial agency mandates, not third-party feeds. |
| Kenya | [HassConsult](https://www.hassconsult.com/) | Pending. Check current owner or developer authority for rentals and sales. |
| Ethiopia | [Ayat candidate](https://www.ayathomes.com/) | Pending. Authenticate the domain with the developer before assessing terms. |
| Somalia | [Somali Property candidate](https://www.somaliaproperty.com/) | Excluded from import. An original advertiser relationship and permission have not been established. Do not copy portal data. |

These are four research leads, not findings of genuine availability. Source-level decisions are **0 permitted, 3 pending, 1 excluded**. Property-level decisions are **0 authorised, 0 pending records, 0 rejected records**. No property was obtained or imported. Cross-tenant fixtures and the test-only .test source are confined to the isolated test cluster. Maploti was inaccessible and was excluded from inventory sourcing. No competitor assets were used.

## Hosted permission controls · 25 December 2026

Counts are unchanged. The hosted database has zero properties or advertiser records. In addition to LICENSED_HOSTS, a server operator must provide INVENTORY_GRANTS as a private JSON array. Each item needs host, publisher, market, evidence, rights and through. The first five must match the row and original hostname exactly. The final field is an inclusive ISO date covering the source expiry. Missing or malformed grants fail closed. Preview, import and publication each check the grant. Revoking a published permission requires immediate batch withdrawal through the administration screen. Removing an environment variable alone does not retract an existing post. Do not add raw evidence or personal contact information to the environment.

The hosted media mirror is documented in [the hosted guide](v6-hosted.md). Studio now supports translated caption labels and an optional installed browser model. It receives only a controlled format and field length categories. Its output must select one fixed lead section. No listing text, photos, contact information or prices enter the prompt. A browser preference permits up to five runs per UTC day per browser storage profile. This is a local usability limit. Cloud inference remains completely disabled. The deterministic caption works without optional storage, a model or a download. The country menu switches selected search and navigation labels between English, Kiswahili, Somali and Amharic. Free text, prices and policy content are unchanged.

## Import contract

Collect written permission or check a compatible licence, confirm advertiser control and keep the evidence in restricted storage outside the repository. Verify original pages, ownership, terms and robots manually first. Do not accept name matching, a public URL or self-entered email as control. Existing record transfers and claim-by-email are disabled. Prefer self-service native submissions, with the author responsible for images and listing accuracy.

An operator adds an independently cleared exact hostname to LICENSED_HOSTS. Local tests admit only inventory.example.test. Paste a UTF-8 CSV including this header or a JSON array of equivalent string-valued objects into Control centre → Source permissions.

```csv
publisher,url,ref,market,rights,evidence,observed,checked,expires,available,city,category,deal,price,currency,period,title
```

- Input is capped at 50 rows and 58,000 characters. The URL must be an HTTPS original detail page on the allowlist without userinfo, query, port or fragment. No server fetch occurs. Confirm the destination has no indirect redirect or tracking identifier.
- Use the original reference, market KE/ET/SO, rights `facts-link-only`, and a `PERM-` identifier referencing private documentation. The reference format is validated. The human reviewer must check the document. Never paste the document, a phone number, an email, images, copied descriptions or a private token.
- Use ISO dates, observed within 14 days, last check no earlier than observation, expiry within 30 days of checking and availability `yes`. Use a concise independently written title. Use the original price as a plain decimal, local currency or USD, deal Sale with Once or Rent with Monthly, Weekly or Yearly. Category must be Apartment, House, Land, Commercial or Development.
- Preview validates rights fields, dates and duplicates by URL and publisher/reference. Confirming revalidates and atomically writes a pending batch. Review each record separately before approval. The public page links directly to the source with an observation date and offers no native enquiry. Remove single entries on complaint, or use Withdraw batch to suppress all records in the batch. Expired references are excluded dynamically even if cleanup misses a run. Restoring a withdrawn batch requires renewed evidence and an operator review.

## Information sources

The V5 catalogue, editorial JSON, source ledger, professional register links, guide references, Watch, Weekly and RSS are preserved. Link-only treatment continues. The EARB 2026 publication is dated evidence, not current standing. [EARB directory](https://members.estateagentsboard.or.ke/directory), [CBK monthly lending data](https://centralbank.go.ke/statistics/commercial-banks-weighted-average-rates/), [National Bank of Ethiopia](https://nbe.gov.et/) and [Central Bank of Somalia](https://centralbank.gov.so/) were inaccessible from this network. No foreign professional register was inferred. Seven scheduled source candidates remain disabled. Instructions and testable data contracts are in [v5.md](v5.md). The normalized monthly CBK adapter rejects invalid chronology, units, changes above two percentage points and stale values. It does not assert a live rate. Monitor requests are bounded, require an exact approved URL, check public addresses and robots, disallow redirects and preserve earlier successful fingerprints. Approve egress and protect against DNS rebinding at the network layer before enabling any host. Legal interpretations, publisher rights and personal accreditation decisions stay with humans.

## Asset manifest

- Existing PIIK shield in `assets/favicon.svg` is paired with the PIIK wordmark. The original full logo is preserved. `assets/imagery/manifest.json` records originals, hashes and intended widths. The residence, apartments, land, skyline, collaboration and diaspora editorial illustrations are decorative. The application withholds the manifest and original unreviewed JPGs. No repository asset is an actual offered property.
- The V6 asset credits route points to the source library. The copyright page links to the necessary font, icon and PDF library notices. Local test fixtures use existing illustrations to exercise the processing path. No property claims are attached to them in the public service.
- Every native photo needs an explicit right-to-publish declaration, moderation and the submitted property relationship. Only re-encoded WebP bytes are persisted in PostgreSQL. Third-party photography import is unavailable.

## Permission and organic acquisition

Example for an authorised person to send after confirming the destination and permission to contact it.

> We run PIIK, a free property discovery service. Would you like to publish your own current listings and manage enquiries directly? If you prefer an external reference, please specify the original pages, fields we may display, duration, attribution and withdrawal contact. We will link enquiries to you and will not reproduce photographs or descriptions without separate permission.

Start with one association or local business group that has approved a demonstration. Show a free self-service poster, profile and cost comparison. Invite willing professionals to share their own published URLs or QR codes. Use native versus external counts, genuine contributors, replies, freshness and actual submissions to judge uptake. Never buy traffic, harvest contact details or automate unsolicited introductions.
