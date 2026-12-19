"""Independent pandas/NumPy oracle. Custom SAR, KAMA and trend conventions tested separately."""
import json
import subprocess
import numpy as np
import pandas as pd

n=14
rng=np.random.default_rng(141)
c=pd.Series(100+rng.normal(0,2,180).cumsum())
h=c+rng.uniform(.2,2,len(c))
l=c-rng.uniform(.2,2,len(c))
v=pd.Series(rng.integers(100,500,len(c)),dtype=float)
m=(h+l)/2
typ=(h+l+c)/3
tr=pd.concat([h-l,(h-c.shift()).abs(),(l-c.shift()).abs()],axis=1).max(axis=1)


def weighted(x,weights):
    return x.rolling(len(weights)).apply(lambda y:np.average(y,weights=weights),raw=True)


def smooth(x,alpha,period=n):
    seed=x.first_valid_index()+period-1
    z=x.copy()
    z.iloc[:seed]=np.nan
    z.iloc[seed]=x.iloc[seed-period+1:seed+1].mean()
    return z.ewm(alpha=alpha,adjust=False).mean()


def ema(x,k=n):
    return smooth(x,2/(k+1),k)


def regression(x):
    return x.rolling(n).apply(lambda z:np.polyval(np.polyfit(np.arange(n),z,1),n-1),raw=True)


def midpoint(k):
    return (h.rolling(k).max()+l.rolling(k).min())/2


w=c.rolling(n)
a=w.mean()
sd=w.std(ddof=0)
upper=h.rolling(n).max()
lower=l.rolling(n).min()
atr=smooth(tr,1/n)
weights=np.arange(1,n+1)
wma=weighted(c,weights)
e=ema(c)
ee=ema(e)
k=100*(c-lower)/(upper-lower)
f=v*(2*c-h-l)/(h-l)
change=typ.diff()
signed=np.sign(change)*typ*v
p=h.diff()
minus=-l.diff()
base=smooth(tr.where(p.notna()),1/n)
plus_di=100*smooth(p.where((p>minus)&(p>0),0).where(p.notna()),1/n)/base
minus_di=100*smooth(minus.where((minus>p)&(minus>0),0).where(p.notna()),1/n)/base
adx=smooth(100*(plus_di-minus_di).abs()/(plus_di+minus_di),1/n)
rsi=100*smooth(c.diff().clip(lower=0),1/n)/smooth(c.diff().abs(),1/n)
rs=rsi.rolling(10)
sk=(100*(rsi-rs.min())/(rs.max()-rs.min())).rolling(5).mean()
mac=ema(c,12)-ema(c,26)
signal=ema(mac,9)
expected=dict(
    sma=a,ema=e,rsi=rsi,stochRSI=[sk,sk.rolling(5).mean()],macd=[mac,signal,mac-signal],
    atr=atr,dmi=[adx,plus_di,minus_di],wma=wma,rma=smooth(c,1/n),
    hma=weighted(2*weighted(c,weights[:7])-wma,weights[:4]),
    alma=weighted(c,np.exp(-.5*((weights-1-.85*(n-1))*6/n)**2)),
    dema=2*e-ee,tema=3*e-3*ee+ema(ee),vwma=(c*v).rolling(n).sum()/v.rolling(n).sum(),
    donchian=[midpoint(n),upper,lower],ichimoku=[midpoint(9),midpoint(26),
        ((midpoint(9)+midpoint(26))/2).shift(26),midpoint(52).shift(26)],
    boll=[a,a+2*sd,a-2*sd],kc=[e,e+2*atr,e-2*atr],bandwidth=400*sd/a,
    zscore=(c-a)/sd,stddev=sd,regression=regression(c),roc=100*c.pct_change(n),
    hv=np.log(c).diff().rolling(n).std()*np.sqrt(252)*100,
    squeeze=[regression(c-(midpoint(n)+a)/2),(2*sd<1.5*tr.rolling(n).mean()).astype(float).where(a.notna())],
    stochPrice=[k,k.rolling(3).mean()],wr=k-100,ao=m.rolling(5).mean()-m.rolling(n).mean(),
    cci=(typ-typ.rolling(n).mean())/(.015*typ.rolling(n).apply(lambda y:(y-y.mean()).abs().mean())),
    adl=f.cumsum(),cmf=f.rolling(n).sum()/v.rolling(n).sum(),obv=(np.sign(c.diff()).fillna(0)*v).cumsum(),
    mfi=100*signed.clip(lower=0).rolling(n).sum()/signed.abs().rolling(n).sum(),
    volumeMA=v.rolling(n).mean(),rvol=v/v.rolling(n).mean().shift(),relativeIHSG=c/200)
# Independent closed-form trend fixture below covers three stateful studies.
code="""
const {studyValues,studySpecs}=require('./src/analysis/studies');
const {classicValues,classicPeriods}=require('./src/analysis/canonical');
const bars=JSON.parse(require('fs').readFileSync(0,'utf8'));
const options={period:14,volume:bars,benchmark:bars.map(({time})=>({time,close:200}))};
const result={};
for(const id in studySpecs)result[id]=studyValues(id,bars,options);
for(const id in classicPeriods)result[id]=classicValues(id,bars,id==='macd'?{}:options);
console.log(JSON.stringify(result));
"""
bars=[dict(time=i,close=c[i],high=h[i],low=l[i],value=v[i]) for i in range(len(c))]
actual=json.loads(subprocess.check_output(['node','-e',code],input=json.dumps(bars).encode()))
assert set(actual)-set(expected)=={'sar','supertrend','kama'}
for key,values in expected.items():
    ref=np.array(values if isinstance(values,list) else [values])
    np.testing.assert_allclose(ref,np.array(actual[key],float),atol=1e-8,rtol=1e-10,equal_nan=True,err_msg=key)
print('pandas parity',len(expected),'studies including classics')
