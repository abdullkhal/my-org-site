"""Build the public link catalogue without promoting observations to endorsements."""
from benchmarks import SERIES

EXTRA = [
    ("cbk", SERIES["publisher"], SERIES["landing_url"], "CBK · " + SERIES["series"] +
     ". Look for the relevant month and units. A banking average cannot predict your mortgage quote."),
    ("firms", "Estate Agents Registration Board (EARB)",
     "https://estateagentsboard.or.ke/find-trusted-estate-agency-firms-through-the-earb-firm-directory/",
     "Firm directory announcement. Ask EARB for the latest directory and check the individual agent separately."),
    ("knbs", "Kenya National Bureau of Statistics (KNBS)", "https://www.knbs.or.ke/",
     "Check geography, period and sample before applying a statistic to your area."),
    ("kra", "Kenya Revenue Authority (KRA)", "https://www.kra.go.ke/",
     "Check current tax guidance for your transaction. No default tax rates are applied here."),
]


def catalogue(sources):
    result = []
    for key, item in sources.items():
        result.append(dict(id=key, publisher=item["authority"], authority=item["title"],
                           landing_url=item.get("public_url"), source_type=item.get("resource_kind", "official guidance"),
                           value_or_excerpt=item["scope"], expiry_or_next_review=item.get("next_review_at"),
                           provenance=item.get("verification_method"), reviewed_at=item.get("checked_at"),
                           confidence_basis="Recorded destination only" if item.get("public_url") else "Pending"))
    for key, name, url, note in EXTRA:
        result.append(dict(id=key, publisher=name, authority=name, landing_url=url, source_type="reference lead",
                           value_or_excerpt=note, expiry_or_next_review=None, provenance="V5 research list",
                           reviewed_at=None, confidence_basis="Destination unconfirmed"))
    for row in result:
        benchmark = row["id"] == "cbk"
        row.update(allowed_reuse="Link only", update_frequency="monthly" if benchmark else "unknown",
                   observed_at=None, published_at=None, effective_at=None, units=SERIES["units"] if benchmark else None,
                   method="manual review", status="needs review", failure_reason="Automated access and reuse pending review")
    return result
