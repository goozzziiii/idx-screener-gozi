// Same report as Personal, but only for the full synthetic fixture and published combinations.
let pendingBundle;
async function staticStudy(request){
  const meta=screenerData.metadata;
  const symbols=request.symbols==='all'?['DEMO','TEST']:[...new Set(request.symbols)].sort();
  if(meta.scope!=='demo'||!meta.research||request.rules||request.regime!=='any'||
     !symbols.length||symbols.length>2||symbols.some(s=>!['DEMO','TEST'].includes(s))||
     ![1,3,5,10,20,60].includes(request.horizon))throw Error('Unsupported synthetic study');
  pendingBundle??=fetch('data/research.json?v='+encodeURIComponent(meta.research)).then(r=>{
    if(!r.ok)throw Error('Study bundle unavailable');
    return r.json();
  }).catch(error=>{pendingBundle=null;throw error;});
  const bundle=await pendingBundle;
  if(bundle.scope!=='demo'||bundle.dataset!==meta.research||bundle.through!==meta.as_of||
      request.start!==bundle.start||request.end!==bundle.through)throw Error('Dataset changed or unsupported dates. Reload the demo.');
  const data=bundle.reports[[request.frame,request.event,symbols.join(',')].join('/')];
  if(!data?.[request.horizon])throw Error('Combination unavailable');
  const horizons=Object.fromEntries(Object.entries(data).map(([h,{rows,...metrics}])=>[h,metrics]));
  const observations=data[request.horizon].rows.map(([symbol,day,through,simple,mfe,mae])=>({symbol,day,through,simple,mfe,mae}));
  return {analysis:bundle.analysis,engine:bundle.engine,basis:'Synthetic · precomputed full sample',
    dataset:bundle.dataset,through:bundle.through,start:bundle.start,frame:request.frame,signal:request.event,
    symbols:symbols.length,constituents:symbols,conditioning:{},horizons,observations};
}
