from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from backend.gozi import demo, production


class PagesIsolation(unittest.TestCase):
    def test_manifest_and_provenance(self):
        with TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            with patch.object(demo.personal, "build_snapshot", wraps=demo.personal.build_snapshot) as snapshot:
                demo.build(site)
            history = snapshot.call_args.args[1]
            bundle = production.load(site / "data/research.json")
            self.assertEqual(len(bundle["reports"]), 135)
            sessions = [b["time"] for b in history["IHSG"]]
            for frame, n, wins in [("1d", 15, 10), ("1w", 7, 2)]:
                study = bundle["reports"][frame + "/bullCRT/DEMO,TEST"]["20"]
                self.assertEqual(study["n"], n)
                self.assertEqual(study["inference"], "insufficient")
                returns, excess = [], []
                for symbol, start, end, simple, mfe, mae in study["rows"]:
                    i = sessions.index(start)
                    self.assertEqual(end, sessions[i+20])
                    path = history[symbol][i+1:i+21]
                    entry = history[symbol][i]["close"]
                    value = path[-1]["close"]/entry-1
                    returns.append(value)
                    excess.append(value-(history["IHSG"][i+20]["close"]/history["IHSG"][i]["close"]-1))
                    self.assertAlmostEqual(simple, value)
                    self.assertAlmostEqual(mfe, max([0]+[b["high"]/entry-1 for b in path]))
                    self.assertAlmostEqual(mae, min([0]+[b["low"]/entry-1 for b in path]))
                self.assertEqual(sum(x>0 for x in returns), wins)
                self.assertAlmostEqual(study["positive"], wins/n)
                self.assertAlmostEqual(study["mean"], sum(returns)/n)
                self.assertAlmostEqual(study["excess"], sum(excess)/n)
            for name in ["market.sqlite3", "src/export.csv", "data/charts/BBCA.json", ".env"]:
                with self.subTest(name=name):
                    extra = site / name
                    extra.touch()
                    with self.assertRaises(ValueError):
                        demo.verify_site(site)
                    extra.unlink()
            chart = site / "data/charts/IHSG.json"
            production.write(chart, {"ticker": "IHSG", "source": "private"})
            with self.assertRaises(ValueError):
                demo.verify_site(site)
