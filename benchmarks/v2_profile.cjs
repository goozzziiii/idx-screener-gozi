// Local snapshot only. Print aggregate memory and execution time, never prices.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const F=require('../src/analysis/factors');
const {execFileSync}=require('node:child_process');
const source=process.argv[2]==='baseline'?
  execFileSync('git',['show','88891602:src/analysis/screen.js'],{encoding:'utf8'}):
  fs.readFileSync('src/analysis/screen.js','utf8');
const dir=process.env.GOZI_CHARTS||'data/charts';
const market={getCandles:async s=>JSON.parse(fs.readFileSync(dir+'/'+s+'.json'))};
const api=vm.runInNewContext(source+';Intelligence',{market,GoziAnalysis:{},harmonicTargets(){},studySpecs:{}});
const symbols=fs.readdirSync(dir).filter(s=>/^[A-Z0-9]{4}\.json$/.test(s)&&s!=='IHSG.json').sort().map(s=>s.slice(0,4));
const heap=()=>{global.gc();return process.memoryUsage().heapUsed/1048576;};
(async()=>{
  const before=heap(),start=performance.now();
  const index=(await api.history('IHSG'))['1d'].candles;
  const w=F.windowOf(index,63,index.at(-1).time);
  const rows=[];
  let compute=0;
  for(const symbol of symbols){
    const data=await api.history(symbol);
    const t=performance.now();
    const r=F.measure(w,symbol,data['1d'].candles);
    if(!r.reason)rows.push(r);
    compute+=performance.now()-t;
  }
  const t=performance.now();
  const ranked=F.score(rows);
  compute+=performance.now()-t;
  assert.ok(ranked.length>0);
  const elapsed=performance.now()-start;
  console.log({universe:symbols.length,aligned:ranked.length,computeMs:Math.round(compute),
    endToEndMs:Math.round(elapsed),retainedMiB:Math.round(heap()-before)});
  assert.ok((await api.history('IHSG'))['1d']);
})();
