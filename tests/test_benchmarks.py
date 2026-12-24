"""Isolated normalized observations only. No public values or network calls."""
from datetime import date
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from scripts import benchmarks as rates


class RateTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "audit.json"
        self.first = dict(rates.SERIES, month="2020-01-01", published_at="2020-02-07",
                          observed_at="2020-02-08", value=10)
        self.second = dict(self.first, month="2020-02-01", published_at="2020-03-07",
                           observed_at="2020-03-08", value=10.2)
        rates.stage(self.path, [self.first])

    def test_update_and_rebuild(self):
        rates.stage(self.path, [self.second])
        archive = json.loads(self.path.read_text())
        self.assertEqual([r["record"] for r in archive], [self.first, self.second])
        page = rates.render(archive[-1]["record"], date(2020, 3, 9))
        self.assertIn("2020-02 · 10.2% per annum · published 2020-03-07", page)
        self.assertNotIn("10.2", rates.render(self.second, date(2020, 7, 1)))
        other = self.path.with_name("rebuilt.json")
        rates.stage(other, [self.first, self.second])
        self.assertEqual(self.path.read_bytes(), other.read_bytes())

    def test_reject_and_rollback_entire_batch(self):
        before = self.path.read_bytes()
        for bad in [dict(units="fraction"), dict(value=16), dict(value=float("nan")), dict(value=True),
                    dict(month="2019-11-01"), dict(publisher="Unknown"), dict(series="mortgage"),
                    dict(observed_at="2018-02-01"), dict(extra=1)]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                rates.stage(self.path, [dict(self.second, **bad)])
            self.assertEqual(before, self.path.read_bytes())
        for batch in [[self.second, self.second], [self.second, {}], []]:
            with self.assertRaises(ValueError):
                rates.stage(self.path, batch)
            self.assertEqual(before, self.path.read_bytes())
