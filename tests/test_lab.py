import unittest

from backend.gozi.harmonic_lab import race, lifecycle, cohort


class LabTests(unittest.TestCase):
    def test_target_and_boundary(self):
        for bull in (True, False):
            price = lambda x: x if bull else 300-x
            s = dict(direction="Bullish" if bull else "Bearish", boundary=price(90),
                     targets=list(map(price, (110,120,130))), state="CONFIRMED")
            def bar(t, low, high):
                a,b = sorted((price(low),price(high)))
                return dict(time=t, low=a, high=b)
            self.assertEqual(race(s,[bar(1,89,132)]), dict(breach=1))
            self.assertEqual(race(s,[bar(1,90,113),bar(2,89,132)]), dict(tp1=1, breach=2))
            self.assertEqual(race(s,[bar(1,95,130)]), dict(tp1=1,tp2=1,tp3=1))
            self.assertEqual(race(s,[bar(1,135,150)]), {})

    def test_outcome_clocks(self):
        events = [dict(id="x", observed=i, state=state, direction="Bullish", targets=[110], boundary=90)
                  for i,state in enumerate(["FORMING","PRZ_REACHED","INVALIDATED"])]
        forming = next(lifecycle(events))
        self.assertNotIn("activation", events[0])
        self.assertEqual(race(forming,[dict(time=i,low=95,high=115) for i in [1,2]]), dict(invalidated=2))
        self.assertEqual(cohort([dict(status="missing"),dict(status="censored")]),
                         dict(n=0,missing=1,censored=1))
