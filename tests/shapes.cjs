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
