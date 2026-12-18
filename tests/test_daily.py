import unittest
from dataclasses import asdict
from datetime import datetime, timezone
from unittest.mock import patch

import pandas as pd

from backend.gozi.daily import DailyUnavailable, refresh

NOW = datetime(2025, 1, 31, 10, tzinfo=timezone.utc)


def row(day="2025-01-31", **changes):
    return dict({"time": day, "open": 105, "high": 110, "low": 99,
                 "close": 106, "volume": 0}, **changes)


def load(rows, **options):
    return refresh("BBCA", now=NOW, source="fixture",
                   providers={"fixture": lambda symbol: rows}, **options)


class DailyTests(unittest.TestCase):
    def test_exchange_date_duplicates_and_metadata(self):
        utc = datetime(2025, 1, 30, 17, tzinfo=timezone.utc)
        result = load([row(utc), row("2025-01-30"), row(close=108)])
        self.assertEqual(result.duplicates, 1)
        self.assertEqual(result.source, "fixture")
        self.assertEqual(result.retrieved_at, int(NOW.timestamp()))
        self.assertEqual(result.data_as_of, "2025-01-31")
        self.assertEqual(asdict(result.bars[-1]), row(close=108))
        self.assertEqual(len(result.bars), 2)

    def test_invalid_batch_preserves_snapshot(self):
        prior = load([row()])
        missing = row()
        del missing["volume"]
        for bad in [missing, row(pd.NaT), row(None), row(high=100), row(low=0), row(volume=-1), row(close=None),
                    row(open=float("inf")), row(volume=float("nan")), row(volume=True),
                    row("2025-02-01"), row(datetime(2025, 1, 31, 9)), row("invalid")]:
            with self.subTest(bad=bad):
                stale = load([row(close=109), bad], prior=prior)
                self.assertTrue(stale.stale_reason)
                self.assertEqual(stale.bars, prior.bars)
                self.assertEqual(stale.retrieved_at, prior.retrieved_at)
        self.assertIsNone(prior.stale_reason)

    def test_no_rollback_or_fabricated_gaps(self):
        old = load([row("2025-01-28")])
        updated = load([row()], prior=old)
        self.assertEqual([b.time for b in updated.bars], ["2025-01-28", "2025-01-31"])
        self.assertTrue(load([row("2025-01-30")], prior=updated).stale_reason)
        self.assertTrue(load([], prior=updated).stale_reason)
        with self.assertRaises(DailyUnavailable):
            load([row("2025-01-30")], expected_day="2025-01-31")
        with self.assertRaises(ValueError):
            refresh("TLKM", prior=updated, source="fixture", providers={"fixture": None})

    @patch("backend.gozi.providers.yahoo.download")
    def test_yahoo_failure_and_recovery(self, download):
        download.side_effect = TimeoutError()
        with self.assertRaises(DailyUnavailable):
            refresh("BBCA", now=NOW)
        download.side_effect = None
        download.return_value = pd.DataFrame([[105, 110, 99, 106, 0]],
            columns=["Open", "High", "Low", "Close", "Volume"],
            index=pd.to_datetime(["2025-01-31"]))
        prior = refresh("BBCA", now=NOW)
        self.assertEqual(asdict(prior.bars[0]), row())
        self.assertEqual(download.call_args.args, ("BBCA.JK",))
        self.assertFalse(download.call_args.kwargs["auto_adjust"])
        download.side_effect = TimeoutError()
        stale = refresh("BBCA", prior=prior, now=NOW)
        self.assertEqual(stale.stale_reason, "provider failure")
        self.assertEqual(stale.bars, prior.bars)
        download.side_effect = None
        self.assertEqual(refresh("BBCA", prior=stale, now=NOW), prior)
