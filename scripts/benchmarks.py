"""Review-only CBK staging. Input is a normalized record, never raw scraped HTML."""
import argparse
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import tempfile

CBK = "https://centralbank.go.ke/statistics/commercial-banks-weighted-average-rates/"
SERIES = dict(publisher="Central Bank of Kenya", landing_url=CBK,
              series="Commercial banks’ weighted average lending rate", units="% per annum")


def validate(record, prior=None, today=None):
    if not isinstance(record, dict) or set(record) != set(SERIES) | {"month", "published_at", "observed_at", "value"}:
        raise ValueError("Unexpected series schema")
    if any(record[k] != v for k, v in SERIES.items()):
        raise ValueError("Wrong publisher, source, series or units")
    month, published, observed = [date.fromisoformat(record[k]) for k in ("month", "published_at", "observed_at")]
    if month.day != 1 or not month <= published <= observed <= (today or date.today()):
        raise ValueError("Check observation and publication dates")
    value = record["value"]
    if type(value) not in (int, float) or not 0 < value < 100:
        raise ValueError("Invalid percent")
    if prior and (record["month"] <= prior["month"] or published < date.fromisoformat(prior["published_at"])
                  or observed < date.fromisoformat(prior["observed_at"]) or abs(value - prior["value"]) > 2):
        raise ValueError("Duplicate, older or unusual change requires review")
    for key in ("month", "published_at", "observed_at"):
        if date.fromisoformat(record[key]).isoformat() != record[key]:
            raise ValueError("Expected ISO date")


def render(record, as_of):
    validate(record, today=as_of)
    if as_of > date.fromisoformat(record["month"]) + timedelta(days=90):
        return "Observation needs review. Figure withheld."
    return (f'{SERIES["series"]} · {record["month"][:7]} · {record["value"]}% per annum · '
            f'published {record["published_at"]} · observed {record["observed_at"]}. '
            'Context only. This is not a mortgage quote.')


def stage(path, records):
    if not isinstance(records, list) or not 1 <= len(records) <= 120:
        raise ValueError("Expected 1–120 monthly records")
    audit = json.loads(path.read_text()) if path.exists() else []
    previous = None
    for index, item in enumerate([*audit, *records]):
        record = item["record"] if index < len(audit) else item
        validate(record, previous)
        digest = hashlib.sha256(json.dumps(record, sort_keys=True).encode()).hexdigest()
        if index < len(audit):
            if digest != item["sha256"]:
                raise ValueError("Archive mismatch")
        else:
            audit.append({"record": record, "sha256": digest, "status": "review only"})
        previous = record
    result = render(previous, date.today())
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as stream:
        json.dump(audit, stream, indent=2, sort_keys=True)
    Path(stream.name).replace(path)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("batch", type=Path)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    if args.archive.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
        parser.error("Keep draft observations outside the public checkout")
    print(stage(args.archive, json.loads(args.batch.read_text())))
