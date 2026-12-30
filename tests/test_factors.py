"""Independent reference for the browser price-only analytics."""
import json
import subprocess
import unittest

import numpy as np
import pandas as pd


class FactorParity(unittest.TestCase):
    def test_matched_paths(self):
        rng = np.random.default_rng(82)
        dates = pd.bdate_range('2023-01-02', periods=320)
        quotes = pd.DataFrame(100 * np.exp(rng.normal(0, .018, size=(320, 4)).cumsum(axis=0)),
                              index=dates, columns=['index', 'a', 'b', 'c'])
        data = {key: [{'time': d.date().isoformat(), 'close': v} for d, v in series.items()]
                for key, series in quotes.items()}
        js = """
        const F=require('./src/analysis/factors');
        const {index,...prices}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
        const w=F.windowOf(index,126,index.at(-1).time);
        const rows=F.score(Object.entries(prices).map(([sym,bars])=>F.measure(w,sym,bars)));
        console.log(JSON.stringify({rows,regime:F.regime(index,w.end),rolling:F.rolling(rows[0],w)}));
        """
        out = json.loads(subprocess.check_output(['node', '-e', js], input=json.dumps(data), text=True))
        sample = quotes.tail(127)
        returns = sample.pct_change().iloc[1:]
        net = (sample.iloc[-1] / sample.iloc[0] - 1) * 100
        ranks = (net.drop('index').rank() - .5) / 3 * 100
        for row in out['rows']:
            symbol = row['symbol']
            x, y = returns[symbol], returns['index']
            expected = dict(momentum=net[symbol], excess=net[symbol]-net['index'],
                            percentile=ranks[symbol], vol=x.std()*np.sqrt(252)*100,
                            tracking=(x-y).std()*np.sqrt(252)*100,
                            beta=np.polyfit(y, x, 1)[0], corr=x.corr(y),
                            drawdown=(sample[symbol]/sample[symbol].cummax()-1).min()*100)
            for key, value in expected.items():
                self.assertAlmostEqual(row[key], value, places=9)
        windows = returns.a.rolling(20)
        np.testing.assert_allclose([r['corr'] for r in out['rolling']], windows.corr(returns['index']).dropna(), atol=1e-10)
        np.testing.assert_allclose([r['vol'] for r in out['rolling']], windows.std().dropna()*np.sqrt(252)*100)
        vol = quotes['index'].pct_change().rolling(20).std().tail(253)
        self.assertAlmostEqual(out['regime']['percentile'], (vol.iloc[:-1] < vol.iloc[-1]).mean()*100)
