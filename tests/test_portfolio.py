"""Independent arithmetic and data-boundary checks for the offline fixed book."""
from fractions import Fraction
import json
import unittest

from backend.gozi import portfolio
from backend.gozi.quant import History


DAYS = [f"2025-01-{n:02d}" for n in range(6, 11)]


def history(symbol, prices, days=DAYS, basis="raw"):
    return History(symbol, basis, tuple(
        dict(time=d, available_on=d, open=x, high=x, low=x, close=x, volume=100)
        for d, x in zip(days, prices)))


class RiskTest(unittest.TestCase):
    def setUp(self):
        self.data = {
            "IHSG": history("IHSG", [1000, 1020, 1070, 1010, 1020]),
            "A": history("A", [100, 104, 96, 106, 110]),
            "B": history("B", [50, 48, 55, 51, 44]),
        }

    def book(self, **opts):
        kwargs = dict(dataset="fixture-1", through=DAYS[-1], start=DAYS[0],
                      shares={"A": 100, "B": -100}, cash=5000, require_vintages=True)
        return portfolio.fixed_book(self.data, **{**kwargs, **opts})

    def test_exact_ledger_reference(self):
        result = self.book(costs={DAYS[1]: 100, DAYS[3]: 50}, sectors={"A": "Tech", "B": "Tech"})
        json.dumps(result, allow_nan=False)
        # Ledger P&L from daily changes in long and short legs, including debits.
        balances = [10000]
        for delta in (400+200-100, -800-700, 1000+400-50, 400+700):
            balances.append(balances[-1]+delta)
        self.assertEqual([r["nav"] for r in result["curve"]], balances)
        dd = result["drawdown"]
        for i, equity in enumerate(balances):
            high = max(balances[:i+1])
            self.assertAlmostEqual(dd["series"][i], Fraction(equity-high, high))
        self.assertAlmostEqual(dd["worst"], -1/7)
        self.assertEqual((dd["peak"], dd["trough"], dd["recovery"]), (DAYS[1], DAYS[2], DAYS[4]))
        self.assertEqual(dd["longest"], 2)
        self.assertAlmostEqual(result["total"], Fraction(1450, 10000))
        self.assertAlmostEqual(result["benchmark_return"], .02)
        self.assertAlmostEqual(result["excess"], .125)
        self.assertEqual(result["contributions"], {"A": .1, "B": .06})
        self.assertAlmostEqual(sum(result["contributions"].values())+result["costs"], result["total"])
        closing = result["closing"]
        self.assertAlmostEqual(closing["hhi"], Fraction(29, 49))
        self.assertAlmostEqual(closing["effective_names"], Fraction(49, 29))
        self.assertAlmostEqual(closing["largest"], Fraction(5, 7))
        self.assertAlmostEqual(closing["sectors"]["Tech"]["net"], Fraction(6600, 11450))
        self.assertAlmostEqual(closing["sectors"]["Tech"]["gross"], Fraction(15400, 11450))

    def test_flat_and_unrecovered(self):
        cash = portfolio.exposure({}, 400)
        self.assertIsNone(cash["hhi"])
        self.assertEqual(cash["gross"], 0)
        dd = portfolio.drawdowns(zip(DAYS, [100, 80, 100, 90, 70]))
        self.assertEqual(dd["peak"], DAYS[2])
        self.assertEqual(dd["underwater"], 2)
        self.assertIsNone(dd["recovery"])

    def test_no_future_data_leaks(self):
        before = self.book(through=DAYS[2])
        for name, series in self.data.items():
            series.bars[3]["close"] = float("inf")
            self.data[name] = History(name, series.basis, series.bars[:4])
        self.assertEqual(before, self.book(through=DAYS[2]))
        self.assertEqual(before["curve"][0]["simple"], None)
        self.assertAlmostEqual(before["curve"][1]["simple"], .06)

    def test_availability(self):
        bar = self.data["A"].bars[1]
        del bar["available_on"]
        with self.assertRaisesRegex(ValueError, "availability"):
            self.book()
        self.assertEqual(self.book(require_vintages=False)["quality"]["unknown_availability"], 1)
        for day, reason in [(DAYS[-1], "late"), (DAYS[0], "invalid"), (None, "invalid")]:
            bar["available_on"] = day
            report = portfolio.audit(self.data, DAYS[-1])
            self.assertEqual(report["equity_counts"][reason], 1)
            with self.assertRaises(ValueError):
                self.book(require_vintages=False)

    def test_supplied_calendar_holes_and_stale(self):
        self.data["IHSG"] = history("IHSG", [1000, 1070, 1010, 1020], DAYS[:1]+DAYS[2:])
        self.data["A"] = history("A", [100, 104, 96, 106])
        self.data["B"].bars[1]["volume"] = 0
        result = portfolio.audit(self.data, DAYS[-1], sessions=DAYS)
        self.assertEqual(result["benchmark_quality"]["missing"], 1)
        for key in ("missing", "stale", "zero_volume", "complete_paths"):
            self.assertEqual(result["equity_counts"][key], 1)
        self.assertEqual(portfolio.audit(self.data, DAYS[-1])["equity_counts"]["off_grid"], 2)
        with self.assertRaises(ValueError):
            self.book(sessions=DAYS)
        with self.assertRaises(ValueError):
            self.book(shares={"B": 100})

    def test_bad_calendar_and_history(self):
        with self.assertRaises(ValueError):
            history("D", [1, 1], DAYS[:1]*2)
        for days in (DAYS[::-1], DAYS[:1]+DAYS, ["2025-01-05", *DAYS]):
            with self.assertRaises(ValueError):
                portfolio.audit(self.data, DAYS[-1], sessions=days)
        self.data["A"].bars[1]["low"] = 150
        with self.assertRaises(ValueError):
            self.book()
        self.data["A"] = history("A", [100]*5, basis="adjusted")
        with self.assertRaises(ValueError):
            self.book()

    def test_invalid_positions_and_costs(self):
        for bad in [dict(dataset=" "), dict(shares={"A": True}), dict(cash=float("nan")),
                    dict(cash=-10000), dict(costs={DAYS[1]: -1}), dict(costs={DAYS[0]: 1}),
                    dict(costs={DAYS[1]: 11000}), dict(through="2025-01-13")]:
            with self.assertRaises(ValueError):
                self.book(**bad)
