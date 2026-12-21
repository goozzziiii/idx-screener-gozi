import unittest

import pandas as pd

from backend.gozi import quant, study


class EventStudyTests(unittest.TestCase):
    def test_paths(self):
        bars = tuple(dict(time=f"2025-01-{i:02}", close=p, high=p+1, low=p-1)
                     for i, p in enumerate([100, 105, 96, 120, 105, 99, 96], 1))
        index = quant.History("INDEX", "raw", bars)
        history = quant.History("TEST", "raw", bars[:3]+bars[4:])
        panel = quant.align(history, index, "2025-01-07")
        rows, counts = study.observations(panel, history, panel.sessions, 2)
        self.assertEqual(counts, dict(signals=7, overlap=3, missing=1, censored=1))
        self.assertEqual(len(rows), 2)
        self.assertAlmostEqual(rows[0]["mfe"], .06)
        self.assertAlmostEqual(rows[0]["mae"], -.05)
        self.assertAlmostEqual(rows[0]["simple"], -.04)
        self.assertEqual(rows[0]["excess"], 0)
        self.assertEqual(study.summarize(rows, 2)["inference"], "insufficient")

    def test_inference(self):
        rows = [dict(session=d*20, symbol=str(i), simple=(i-d)/100, excess=0, mfe=.1, mae=-.2)
                for i in range(12) for d in range(12)]
        ref = pd.DataFrame(rows).simple
        result = study.summarize(rows, 5)
        self.assertEqual(result, study.summarize(rows, 5))
        self.assertAlmostEqual(result["sd"], ref.std())
        self.assertAlmostEqual(result["quantiles"]["p05"], ref.quantile(.05))
        self.assertAlmostEqual(result["positive"], (ref>0).mean())
        self.assertEqual(sum(result["histogram"]["counts"]), len(rows))
        self.assertEqual(result["ci95"]["excess"], [0,0])
        low, high = result["ci95"]["mean"]
        self.assertLess(low, 0)
        self.assertGreater(high, 0)
        self.assertNotIn("ci95", study.summarize(rows, 60))
        self.assertNotIn("ci95", study.summarize([dict(r,symbol="A") for r in rows], 5))

    def test_conditions(self):
        stamp = "2025-01-10"
        filters = dict(sector="A", liquidity=(1, 2))
        record = dict(sector="A", liquidity=1.5, available="2025-01-11")
        contexts = {("A", stamp):record}
        self.assertIsNone(study.matches("A", stamp, contexts, filters))
        record["available"] = stamp
        self.assertTrue(study.matches("A", stamp, contexts, filters))
        self.assertFalse(study.matches("A", stamp, contexts, dict(sector="B")))
        self.assertIsNone(study.matches("A", stamp, contexts, dict(trend=True)))
