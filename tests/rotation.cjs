const assert=require('node:assert/strict');
const rotation=require('../src/app/rotation');
const math=require('../src/analysis/breadth');

// Independent endpoint check for an equal-weight sector containing the stock itself.
const bars=values=>values.map((close,i)=>({time:'session-'+i,close}));
const index=bars([104,103,102,106,109,108,102,107,103,110]);
const a=bars([100,104,101,106,100,110,112,116,120,130]);
const b=bars([200,180,170,190,180,180,180,190,210,216]);
const series=new Map([['A',a],['B',b]]);
const stock={mode:'stock',name:'A',members:['A']},sector={members:['A','B']};
const compute=bench=>rotation.calculate({index,series},[stock],5,bench)[0].points.get(9);
const stockGrowth=130/100,priorStock=110/100;
const sectorGrowth=(stockGrowth+216/180)/2,priorSector=(priorStock+180/200)/2;
const expected=compute(sector);
assert.ok(Math.abs(expected.x-100*stockGrowth/sectorGrowth)<1e-10);
assert.ok(Math.abs(expected.y-100*(stockGrowth/sectorGrowth)/(priorStock/priorSector))<1e-10);
assert.equal(expected.sectorN,2);
assert.deepEqual(compute(null),math.rotation(index,series,['A'],5,1)[0]);
assert.equal(compute({members:['A','B','C','D','E']}),undefined);
a[4]=null;
assert.equal(compute(sector),undefined);
assert.deepEqual(rotation.relative([{date:'missing',x:100,y:100}],new Map()),[]);
const values=[null,NaN,-1,0,.25,1,9,10,99,100,500];
const buckets=rotation.liquidity(values.map((tx_miliar,i)=>({ticker:String(i),tx_miliar})));
assert.deepEqual(buckets.map(g=>g.members),[['9','10'],['7','8'],['5','6'],['4']]);
console.log('Rotation benchmark, pairing, missing sessions and liquidity thresholds passed');

// Projection changes pixels only. Even a distant head must be on the plot and reversible.
const observations=[96,97,98,99,100,101,102,103,104,105,5000];
const axis=rotation.axisScale(observations);
assert.ok(axis.compressed);
assert.ok(axis.project(104)>.3);
assert.equal(axis.project(5000),1);
assert.equal(axis.project(100),0);
for(const v of observations)assert.ok(Math.abs(axis.value(axis.project(v))-v)<1e-8);
assert.equal(rotation.axisScale([100,100,100]).project(100),0);
assert.equal(rotation.axisScale([96,97,98,101,103]).compressed,false);
