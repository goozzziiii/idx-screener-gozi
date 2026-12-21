"""Snapshot uses inclusive MA20. A zero observation differs from zero baseline."""
import unittest
import pandas as pd
from screener import process_timeframe


class VolumeRatio(unittest.TestCase):
    def test_denominator(self):
        for values, expected in [([100]*19, None), ([0]*20, None),
                                 ([100]*19+[0], 0), ([50]*20, 1)]:
            with self.subTest(expected=expected):
                frame = pd.DataFrame(dict(Open=100, High=101, Low=99, Close=100,
                                          Volume=values), index=pd.date_range('2025-01-01', periods=len(values)))
                _, row = process_timeframe(frame, 'TEST', '1d', frame.index[-1])
                self.assertEqual(row['vol_ratio'], expected)
