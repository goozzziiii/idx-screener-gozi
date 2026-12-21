from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from backend.gozi import enrichment as e


class Imports(unittest.TestCase):
    def test_private_only(self):
        with self.assertRaises(ValueError):
            e.location(Path.cwd())

    def test_append_and_recover(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            path=root/"input.csv"
            first="financial,TEST,EPS,2025-01-01,2025-02-01T10:00:00+07:00,5,IDR,fixture"
            other="session,IDX,morning,2025-03-04T09:00:00+07:00,2025-01-01T00:00:00+07:00,2025-03-04T12:00:00+07:00,WIB,fixture"
            def load(*rows):
                path.write_text('\n'.join([e.HEADER,*rows]))
                e.ingest(root,path)
            load(first)
            load(first)
            for bad in (first.replace(",5,",",nan,"),first.replace(",5,",",7,"),
                        other.replace("12:00","08:00"),other.replace("+07:00","")):
                with self.assertRaises(ValueError):
                    load(other,bad)
            db=sqlite3.connect(e.location(root))
            self.assertEqual(db.execute("select value from observations").fetchall(),[("5",)])
            db.close()
            load(other)
            self.assertEqual(len(e.status(root,calendar=True)["sessions"]),1)
