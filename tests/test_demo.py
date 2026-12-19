from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from backend.gozi import demo, production


class PagesIsolation(unittest.TestCase):
    def test_manifest_and_provenance(self):
        with TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            demo.build(site)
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
