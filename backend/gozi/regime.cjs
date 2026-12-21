// Same 20-session warmup + 120 prior percentiles as the interactive breadth view.
// Read a single immutable Personal snapshot. Output only the final two aggregates.
const fs=require('node:fs'),path=require('node:path');
const math=require('../../src/analysis/breadth.js');
const data=process.argv[2];
function read(name){
  const file=path.join(data,name+'.json');
  if(!fs.lstatSync(file).isFile())throw Error('Unexpected snapshot file');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
const screen=read('screener_idx');
if(screen.metadata.scope!=='personal'||!fs.lstatSync(path.join(data,'charts')).isDirectory())throw Error('Expected Personal');
const index=read('charts/IHSG')['1d'].candles.slice(-142);
if(index.at(-1)?.time!==screen['1d'].all_data.IHSG.last_date)throw Error('Mismatched benchmark');
const series=Object.keys(screen['1d'].all_data).filter(s=>s!=='IHSG').map(s=>{
  if(!/^[A-Z0-9]{4}$/.test(s))return [];
  try{return math.align(index,read('charts/'+s)['1d']);}catch{return [];}
});
process.stdout.write(JSON.stringify(math.sentiment(index,series).sessions.slice(-2)));
