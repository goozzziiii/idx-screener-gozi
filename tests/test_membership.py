"""Synthetic BEI metadata exercises the private-only integration, without a feed."""
import hashlib
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.request import urlopen
from urllib.error import HTTPError

from backend.gozi import local, membership, public_assets


class Membership(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folder = self.root / "indices"
        self.folder.mkdir()
        payload = b"%PDF-Synthetic fixture only"
        self.digest = hashlib.sha256(payload).hexdigest()
        (self.folder / (self.digest + ".pdf")).write_bytes(payload)
        self.session = "2025-03-28"
        self.screen = {"metadata": {"scope": "personal", "as_of": self.session},
                       "1d": {"all_data": {s: {"ticker": s, "last_date": self.session}
                                           for s in ("IHSG", "DEMO", "TEST", "MOCK")}}}
        self.screen["1d"]["all_data"]["DEMO"]["last_date"] = "2025-03-27"
        self.base = dict(notice="A", source="https://www.idx.co.id/fixture.pdf", sha256=self.digest,
                         announced="2025-02-23", effective="2025-03-01", through="2025-03-31",
                         count=2, members=["DEMO", "MOCK"])
        self.revision = dict(self.base, notice="B", announced="2025-03-20", effective=self.session,
                             supersedes="A", members=["DEMO", "TEST"])
        self.doc = dict(reviewed_through=self.session, verified=True, private_use_reference="Synthetic only",
                        indices={"ISSI": dict(family="syariah", notices=[self.base, self.revision])})
        self.file = self.folder / "manifest.json"

    def save(self):
        self.file.write_text(json.dumps(self.doc))

    def test_loopback_overlay_only(self):
        self.save()
        data = self.root / "snapshot-demo/data"
        data.mkdir(parents=True)
        (self.root / "current.txt").write_text("snapshot-demo")
        path = data / "screener_idx.json"
        path.write_text(json.dumps(self.screen))
        with local.server(self.root, port=0, historical=True) as server:
            thread = threading.Thread(target=server.serve_forever)
            thread.start()
            try:
                url = f"http://127.0.0.1:{server.server_port}/"
                with urlopen(url + "data/screener_idx.json", timeout=5) as stream:
                    rows = json.load(stream)["1d"]["all_data"]
                self.assertNotIn("membership", rows["MOCK"])
                self.assertEqual(rows["TEST"]["membership"]["indices"], ["ISSI"])
                self.assertTrue(rows["TEST"]["membership"]["syariah"])
                self.assertEqual(rows["DEMO"]["membership"]["notices"]["ISSI"][-1]["notice"], "B")
                with self.assertRaises(HTTPError) as error:
                    urlopen(url + "indices/manifest.json", timeout=5)
                self.assertEqual(error.exception.code, 404)
            finally:
                server.shutdown()
                thread.join()
        self.assertEqual(json.loads(path.read_text()), self.screen)
        _, report = membership.review(self.root, self.screen)
        self.assertEqual(report["ISSI"]["aligned"], 1)
        for frame in ("1d", "1w", "1m"):
            with self.assertRaises(ValueError):
                public_assets.reject_membership({frame: {"all_data": rows}})

    def test_incomplete_archive_and_pending_evidence(self):
        self.revision["members"] = ["TEST", "MISS"]
        self.save()
        rows, report = membership.review(self.root, self.screen)
        self.assertEqual(rows, {})
        self.assertEqual(report["ISSI"]["missing"], ["MISS"])
        self.doc["verified"] = False
        self.save()
        preview = membership.preliminary(self.file, self.screen)
        self.assertFalse(preview["indices"]["ISSI"]["active"])
        with self.assertRaises(ValueError):
            membership.review(self.root, self.screen)

    def test_bad_evidence_does_not_disable_prices(self):
        raw = json.dumps(self.screen).encode()
        for obj, key, value in [
            (self.doc, "reviewed_through", "2025-03-27"), (self.doc, "private_use_reference", " "),
            (self.revision, "source", "https://idx.co.id.example.org/test.pdf"),
            (self.base, "sha256", "0"*64), (self.base, "count", 3),
            (self.revision, "members", ["TEST", "TEST"]), (self.revision, "supersedes", "X"),
            (self.revision, "through", "2025-03-27"), (self.revision, "effective", "2025-03-29"),
            (self.revision, "announced", "2025-03-29"), (self.revision, "members", ["IHSG", "TEST"]),
            (self.doc, "indices", {"IDX30": self.doc["indices"]["ISSI"]}),
        ]:
            with self.subTest(key=key):
                old = obj[key]
                obj[key] = value
                self.save()
                self.assertEqual(membership.attach(self.root, raw), raw)
                obj[key] = old
        (self.folder / (self.digest + ".pdf")).write_bytes(b"%PDF-changed")
        self.save()
        self.assertEqual(membership.attach(self.root, raw), raw)

    def test_cannot_infer_syariah_from_an_arbitrary_family(self):
        for code in ("LQ45", "UNKNOWN"):
            self.doc["indices"] = {code: dict(family="syariah", notices=[self.base])}
            self.save()
            with self.assertRaisesRegex(ValueError, "unsupported index family"):
                membership.review(self.root, self.screen)

    def test_fixed_sizes(self):
        for code, count in [("IDX30", 30), ("LQ45", 45), ("IDX80", 80), ("KOMPAS100", 100)]:
            sample = {"members": [f"T{i:03}" for i in range(count)], "count": count}
            self.assertEqual(len(membership.constituents(sample, code)), count)
            sample["members"].pop()
            sample["count"] -= 1
            with self.assertRaises(ValueError):
                membership.constituents(sample, code)
