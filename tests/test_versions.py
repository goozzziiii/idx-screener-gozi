"""Exercise the marker code path on any host without emulating Windows APIs."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from backend.gozi import versions


class TextPointer(unittest.TestCase):
    def test_reopen_and_switch_in_path_with_spaces(self):
        with TemporaryDirectory() as temp:
            root = Path(temp).resolve() / "Personal IDX"
            root.mkdir()
            old = root / "snapshot-old"
            old.mkdir()
            marker = root / "current.txt"
            marker.write_text(old.name + "\r\n")
            self.assertEqual(versions.active(root), old)
            stage = root / "new"
            (stage / "data").mkdir(parents=True)
            published = versions.publish(stage)
            self.assertEqual(published, root / "snapshot-new" / "data")
            self.assertEqual(versions.active(root), published.parent)
            self.assertTrue(old.is_dir())
            self.assertFalse((root / "current").exists())
            for bad in ("../snapshot-old", "snapshot-missing", ""):
                marker.write_text(bad)
                with self.assertRaises(ValueError):
                    versions.active(root)
