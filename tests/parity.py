"""Offline cross-runtime reference, pandas rolling windows and NumPy least squares."""
import json
import subprocess
import numpy as np
import pandas as pd

prices = pd.Series(100 + np.sin(np.arange(90)/5)*8 + np.arange(90)/30)
w = prices.rolling(20)
expected = dict(stddev=w.std(ddof=0), zscore=(prices-w.mean())/w.std(ddof=0),
                wma=w.apply(lambda a: np.average(a, weights=np.arange(1,21))),
                regression=w.apply(lambda a: np.polyval(np.polyfit(np.arange(20),a,1),19)),
                roc=prices.pct_change(20)*100, bandwidth=400*w.std(ddof=0)/w.mean())
code = """
const {studyValues}=require('./src/analysis/studies');
const rows=JSON.parse(require('fs').readFileSync(0,'utf8')).map(close=>({close,high:close,low:close}));
console.log(JSON.stringify(process.argv.slice(1).map(k=>studyValues(k,rows,{period:20})[0])));
"""
values = json.loads(subprocess.check_output(['node','-e',code,*expected],input=json.dumps(prices.tolist()).encode()))
for series, actual in zip(expected.values(),values):
    np.testing.assert_allclose(series,np.array(actual,dtype=float),atol=1e-9,equal_nan=True)
