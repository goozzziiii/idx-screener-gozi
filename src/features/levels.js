// Graphite adapter. Calculations run once per immutable bar prefix and settings change.
const levelCatalog={
  kde:{title:'KDE · Statistical Support & Resistance',color:'#54b8ef',bandwidth:1},
  fibCluster:{title:'Fibonacci Clusters',color:'#e3a24e',percent:4,tolerance:.5,atrMultiple:0,
    retracements:'0.382,0.5,0.618,0.786',extensions:'1.272,1.618'}
};
const levelCache=new Map();
for(const [key,{title,...settings}] of Object.entries(levelCatalog)){
  const defaults={...settings,limit:4,lookback:150,visible:true,active:false};
  DEFAULT_IND_CONFIG[key]=defaults;
  INDICATOR_CATALOG_META.push({key,title,cat:'OVERLAY',author:'GOZI',desc:key==='kde'?'Gaussian density · trailing closes':'Confirmed swings · independent legs'});
  registerIndicator({id:key,label:title,defaultParams:defaults,validate:p=>p.lookback>1,
    compute:(bars,p)=>key==='kde'?GoziLevels.kde(bars,p):GoziLevels.fibonacci(bars,swingLevels(bars,p),p)});
}
indConfig=loadSavedIndConfig();

function levelSettings(key,body,c){
  const params=key==='kde'?[['bandwidth','Bandwidth % of close',[.05,20,.05]]]:[
    ['percent','Swing %',[.1,40,.1]],['tolerance','Max width %',[.01,10,.01]],
    ['atrMultiple','ATR × (0 uses %)',[0,10,.05]],['retracements','Retracements','text'],
    ['extensions','Extensions','text']];
  proFields(body,[['lookback','Lookback bars',[10,2000,1]],...params,['limit','Visible levels',[1,12,1]],['color','Color','color']],c);
  element(body,'small',key==='kde'?'Strength = closes within one bandwidth / observations.':'Separate decimal ratios with commas. Minimum two distinct swings.');
}
function saveLevelSettings(key){
  const draft={...indConfig[key]};
  saveProFields(draft);
  try{
    computeIndicator(key,currentChartData.candles,draft);
    indConfig[key]=draft;
    return true;
  }catch(e){showToast(e.message);return false;}
}
function paintLevels(key,width){
  if(!isIndShown(key))return '';
  const bars=currentChartData.candles;
  if(!validSwingSeries(bars))return '';
  const c=indConfig[key],signature=JSON.stringify(c);
  let cached=levelCache.get(key);
  if(cached?.bars!==bars||cached.signature!==signature){
    cached={bars,signature,items:computeIndicator(key,bars,c)};
    levelCache.set(key,cached);
  }
  const color=/^#[0-9a-f]{6}$/i.test(c.color)?c.color:'#54b8ef';
  const start=Math.max(0,mainChart.timeScale().logicalToCoordinate(Math.max(0,bars.length-c.lookback))??0);
  const end=width-mainChart.priceScale('right').width();
  if(start>=end)return '';
  let svg='';
  for(const item of cached.items){
    const y=candleSeries.priceToCoordinate(item.price);
    if(y==null)continue;
    const density=key==='kde';
    const text=(density?'KDE '+item.nearby+'/'+item.observations:'Fib ×'+item.swings)+' · '+item.price.toFixed(2);
    if(!density){
      const top=candleSeries.priceToCoordinate(item.high),bottom=candleSeries.priceToCoordinate(item.low);
      svg+='<rect x="'+start+'" y="'+top+'" width="'+(end-start)+'" height="'+Math.max(2,bottom-top)+'" fill="'+color+'" opacity=".14"/>';
    }
    svg+='<path d="M'+start+' '+y+'H'+end+'" stroke="'+color+'" stroke-dasharray="'+(density?'3 4':'7 3')+'"/>';
    svg+='<text x="'+(density?end-5:start+5)+'" y="'+(y-3)+'" text-anchor="'+(density?'end':'start')+'" font-size="10" stroke="var(--bg-panel)" stroke-width="3" paint-order="stroke" fill="'+color+'">'+text+'</text>';
  }
  return svg;
}
