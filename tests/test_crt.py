import unittest

import pandas as pd

from indicators import analyze_crt, is_last_candle_closed


class TestClose(unittest.TestCase):
    def test_incomplete_friday_month_end(self):
        for tf in ("1d", "1w", "1m"):
            for hour, expected in (("09:00", False), ("16:29", False), ("16:30", True)):
                closed = is_last_candle_closed("2025-01-31", tf, now=f"2025-01-31T{hour}+07:00")
                self.assertEqual(closed, expected)

    def test_same_pattern_changes_status_only_after_close(self):
        frame = pd.DataFrame([[105, 110, 100, 105]] * 4 + [[105, 108, 97, 106]],
                             columns=["Open", "High", "Low", "Close"],
                             index=pd.date_range("2025-01-27", periods=5))
        for closed, expected in [(False, "POTENTIAL"), (True, "CONFIRMED")]:
            result = analyze_crt(frame, last_bar_closed=closed)
            self.assertEqual(result["latest_setup"]["status"], expected)
