"""Independent ledger parity against NumPy, with actual next-open execution."""
import json
import subprocess
import unittest

import numpy as np
import pandas as pd


class PerformanceParity(unittest.TestCase):
    def test_execution(self):
        dates = pd.bdate_range('2023-01-02', periods=300)
        js = r"""
const vm=require('node:vm'), fs=require('node:fs');
const ctx=vm.createContext({snapToIDXTick:x=>x,getIDXTickSize:()=>1});
for(const name of ['core/registry','features/indicators','features/backtest']){
  let code=fs.readFileSync('src/'+name+'.js','utf8').split('// 6. INDICATORS')[0];
  if(name.endsWith('backtest'))code=code.slice(code.indexOf('function evaluateStrategy'),code.indexOf('function renderBacktestResults'));
  vm.runInContext(code,ctx);
}
const dates=JSON.parse(fs.readFileSync(0,'utf8'));
const candles=dates.map((time,i)=>({time,open:100,high:i%4===1?111:101,low:i%4===3?94:99,close:100}));
const volume=dates.map(time=>({time,value:20000}));
const result=ctx.evaluateStrategy({candles,volume},
 'function onBar({i}){if(i%2===0)return {action:"BUY",entry:100,sl:95,tp:110}}',
 {initCapital:1000000,feeBuy:.0015,feeSell:.0025,bps:15,mode:'next',riskPct:.01});
const reference=dates.map((time,i)=>({time,close:100+i/10}));
const report=require('./src/analysis/performance').stats(result,1000000,'1d',reference);
console.log(JSON.stringify([result.trades,result.equityCurve,report.metrics]));
"""
        data = subprocess.check_output(['node','-e',js], text=True,
                                       input=json.dumps(dates.strftime('%Y-%m-%d').tolist()))
        trades, curve, metrics = json.loads(data)
        self.assertEqual(len(trades), 150)
        lots = np.array([t['lots'] for t in trades])
        exit_price = np.tile([110,95],75)*.9985
        net = 100*lots*(exit_price*(1-.0025) - 100*1.0015*(1+.0015))
        np.testing.assert_allclose(net,[t['netPnL'] for t in trades])
        pnl = np.zeros(300)
        pnl[1::2] = net
        wealth = pd.Series(1e6+pnl.cumsum(), index=dates)
        np.testing.assert_allclose(wealth.round(),[r['value'] for r in curve],atol=1)
        r = wealth.pct_change().fillna(0)
        dd = wealth/wealth.cummax()-1
        duration = (dd<0).groupby((dd==0).cumsum()).sum().max()
        cagr = (wealth.iloc[-1]/1e6)**(365.2425/(dates[-1]-dates[0]).days)-1
        expected = dict(total=wealth.iloc[-1]/1e6-1, cagr=cagr, vol=r.std()*np.sqrt(252),
                        sharpe=r.mean()/r.std()*np.sqrt(252),
                        sortino=r.mean()/np.sqrt(np.mean(r.clip(upper=0)**2))*np.sqrt(252),
                        calmar=cagr/-dd.min(), worst=dd.min(), longest=duration,
                        profitFactor=net[net>0].sum()/-net[net<0].sum(),
                        expectancy=net.mean(), benchmark=.299)
        for key, value in expected.items():
            self.assertAlmostEqual(metrics[key], value, places=7, msg=key)

    def test_circular_blocks(self):
        js = """console.log(JSON.stringify(require('./src/analysis/robustness').simulate(
            Array.from({length:120}, (_,i)=>[.01,-.02,.015][i%3]),1616,10)))"""
        result = json.loads(subprocess.check_output(['node','-e',js], text=True))
        state = 1616
        starts = []
        for _ in range(12000):
            state = (1664525*state+1013904223) % 2**32
            starts.append(state*120//2**32)
        ids = (np.array(starts).reshape(-1,1)+np.arange(10))%120
        sample = np.tile([.01,-.02,.015],40)[ids].reshape(1000,120)
        paths = np.column_stack([np.ones(1000),np.cumprod(1+sample,axis=1)])
        dd = np.min(paths/np.maximum.accumulate(paths,axis=1)-1,axis=1)
        for key, values in [('returnCI',paths[:,-1]-1),('drawdown',dd)]:
            np.testing.assert_allclose(result[key],np.quantile(values,[.025,.5,.975]),atol=1e-12)
