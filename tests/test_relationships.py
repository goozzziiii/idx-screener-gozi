import json
import subprocess
import unittest

import numpy as np
import pandas as pd


class Relationships(unittest.TestCase):
    def test_aligned(self):
        x = pd.Series([1,1,2,3,None,5,7,4,2,6,9,8,7,6,3,4,2,1,3,5,8,4,2,3,9,5])
        y = pd.Series([2,4,6,5,2,1,3,5,7,1,7,6,4,2,3,4,5,6,1,3,7,6,2,3,9,4])
        js = """const r=require('./src/analysis/relationships');
        const [a,b]=JSON.parse(require('fs').readFileSync(0,'utf8'));
        console.log(JSON.stringify([r.pair(a,b),r.pair(a,b,'spearman'),r.rolling(a,b,'pearson',15),
          r.pair(a,a.map(()=>1)),r.pair(a,b,'pearson',26)]));"""
        results = json.loads(subprocess.check_output(['node','-e',js],text=True,
                            input='['+x.to_json(orient='values')+','+y.to_json(orient='values')+']'))
        p,s,r,constant,short = results
        self.assertEqual(p['n'],25)
        self.assertAlmostEqual(p['r'],x.corr(y))
        self.assertAlmostEqual(p['distance'],np.sqrt(2*(1-x.corr(y))))
        self.assertAlmostEqual(s['r'],x.rank().corr(y[x.notna()].rank()))
        ref=x.rolling(15,min_periods=12).corr(y).iloc[14:]
        np.testing.assert_allclose(r['values'],ref)
        self.assertAlmostEqual(r['sd'],ref.std())
        self.assertIsNone(constant['r'])
        self.assertIsNone(short['r'])
