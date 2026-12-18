import unittest
from backend.gozi.coverage import breadth, validate_actions


class Coverage(unittest.TestCase):
    def test_denominators(self):
        result = breadth([dict(change_pct=0, ma20=10, above_ma20=True), dict(change_pct=None),
                          dict(change_pct=-2, ma20=None, above_ma20=False)])
        self.assertEqual((result["flat"], result["down"], result["denominator"]), (1, 1, 2))
        self.assertEqual(result["above_ma20_pct"], 100)
        self.assertIsNone(result["above_ma50_pct"])

    def test_action_contract(self):
        event = dict(id="test", ticker="TEST", type="dividend", amount=10,
                     currency="IDR", source="fixture", source_url="https://example.org/",
                     ex_date="2025-01-03")
        validate_actions(dict(events=[event]))
        for events in ([event, event], [dict(event, amount=None)], [dict(event, ex_date="bad")],
                       [dict(event, type="split")], [dict(event, source_url="")]):
            with self.assertRaises(ValueError):
                validate_actions(dict(events=events))
