"""Density reference via Python's NormalDist and independent directed 5-0 constraints."""
from statistics import NormalDist
import json
import subprocess

prices=[100,102,101,99,98,135,130,133,132,134,100]
cases=[]
for sign in [1,-1]:
    for ab in [1,1.15,1.3,1.6,1.8]:
        for bc in [1.4,1.65,1.95,2,2.2,2.5]:
            for cd in [.4,.5,.6]:
                x,a=200,200+sign*20
                b=a-sign*20*ab
                c=b+sign*20*ab*bc
                d=c-sign*20*ab*bc*cd
                cases.append([x,a,b,c,d])
js="""
const {kde}=require('./src/analysis/levels');
const {harmonicProjection}=require('./src/analysis/harmonic');
const [prices,cases]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const peaks=kde(prices.map(close=>({close})),{bandwidth:2});
const hits=cases.map(v=>{
  const z=harmonicProjection('5-0',v.slice(0,4).map((price,index)=>({price,index,time:index})));
  return !!z?.evaluate(v[4]);
});
console.log(JSON.stringify([peaks,hits]));
"""
peaks,hits=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps([prices,cases]).encode()))
assert len(peaks)==2
kernel=[NormalDist(p,2) for p in prices]
def density(x):
    return sum(n.pdf(x) for n in kernel)/len(kernel)
for p in peaks:
    x=p['price']
    assert abs(p['density']-density(x))<1e-10
    assert density(x)>max(density(x-.01),density(x+.01))
def within(value,lo,hi):
    return lo/1.03<=value<=hi*1.03
for (x,a,b,c,d),hit in zip(cases,hits):
    assert hit==all([within((a-b)/(a-x),1.13,1.618),within((c-b)/(a-b),1.618,2.24),
                     within((c-d)/(c-b),.5,.5),within((c-d)/(a-b),1,1)])
assert 0<sum(hits)<len(hits)
print("KDE and 5-0 directed checks",len(cases),sum(hits))
