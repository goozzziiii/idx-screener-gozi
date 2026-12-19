const {performance}=require('node:perf_hooks');
const {studyValues,studySpecs}=require('../src/analysis/studies');
const {swingLevels}=require('../src/analysis/swings');
const {harmonicStream}=require('../src/analysis/harmonic');
const {detectShapes}=require('../src/analysis/patterns');
const bars=Array.from({length:320},(_,time)=>{
  const close=100+10*Math.sin(time/4)+3*Math.cos(time/12);
  return {time,open:close,high:close+1,low:close-1,close};
});
const volume=bars.map(({time})=>({time,value:1000+time}));
for(const [name,run] of Object.entries({
  studies:()=>Object.keys(studySpecs).forEach(key=>studyValues(key,bars,{volume,benchmark:bars})),
  harmonic:()=>bars.forEach(harmonicStream().push),
  patterns:()=>detectShapes(bars,swingLevels(bars))
})){
  run();
  const samples=Array.from({length:21},()=>{const t=performance.now();run();return performance.now()-t;});
  console.log(name,'median ms',samples.sort((a,b)=>a-b)[10].toFixed(2));
}
