const assert=require('node:assert/strict');
const {detectShapes}=require('../src/analysis/patterns');
function scan(prices,close){
 const confirmed=prices.map((price,index)=>({price,index,time:index,type:index%2?-1:1,confirmationIndex:index+1,confirmedAt:index+1}));
 return detectShapes([...prices,close].map((close,time)=>({close,time})),[{confirmed},{confirmed}]);
}
assert.equal(scan([120,100,120],110)[0].state,'FORMING');
assert.equal(scan([120,100,120],99)[0].state,'CONFIRMED');
assert.equal(scan([120,100,120],122)[0].state,'INVALIDATED');
assert.equal(scan([120,100,120],99).length,1);
assert.equal(scan([120,100,140,100,120],95).at(-1).name,'Head and Shoulders');
assert.equal(scan([120,90,120,95,120,100],121).at(-1).name,'Ascending Triangle');
assert.equal(scan([120,90,115,95,110,100],112).at(-1).name,'Symmetrical Triangle');
for(const [name,pattern,last,inverse] of [
  ['Triple Top',[120,100,121,99,120],94,'Triple Bottom'],
  ['Double Top',[120,95,121],94,'Double Bottom'],
  ['Head and Shoulders',[120,96,138,96,120],95,'Inverse Head and Shoulders'],
  ['Ascending Triangle',[130,80,130,90,130,100],135,'Descending Triangle'],
  ['Symmetrical Triangle',[140,70,130,80,120,90],125,'Symmetrical Triangle'],
  ['Rising Wedge',[120,80,125,95,130,110],100,'Falling Wedge'],
  ['Ascending Channel',[120,90,130,100,140,110],151,'Descending Channel'],
  ['Horizontal Channel / Rectangle',[120,90,120,90,120,90],130,'Horizontal Channel / Rectangle'],
  ['Broadening Formation',[120,90,130,80,140,70],160,'Broadening Formation'],
  ['Bull Flag',[50,60,70,140,120,136,116,132,112],140,'Bear Flag'],
  ['Bull Pennant',[50,60,70,150,110,145,115,140,120],150,'Bear Pennant']
]){
  for(const sign of [1,-1]){
    const mirror=x=>sign===1?x:300-x;
    const pole=name.startsWith('Bull ');
    const confirmed=pattern.map((x,index)=>({price:mirror(x),time:index,index,type:sign*(index%2?-1:1),confirmedAt:index+1,confirmationIndex:index+1}));
    if(pole){confirmed.splice(0,2);Object.assign(confirmed[0],{time:0,index:0,price:mirror(32)});}
    // Pole is the low preceding the six consolidating pivots.
    if(pole)for(const p of confirmed)p.type*=-1;
    const bars=[...pattern,last].map((x,time)=>({close:mirror(x),time}));
    const expected=sign===1?name:inverse;
    const result=detectShapes(bars,[{confirmed}]).find(p=>p.name===expected);
    assert.equal(result?.state,'CONFIRMED',expected);
    assert.equal(result.confirmedAt,pattern.length);
    assert.ok(!detectShapes(bars.slice(0,-1),[{confirmed}]).some(p=>p.id===result.id));
  }
}
assert.equal(scan([120,115,99],98).length,0);
