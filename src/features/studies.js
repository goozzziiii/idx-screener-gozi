// Register before state restoration so templates and favorites share the existing catalog.
for(const [key,[title,period,pane]] of Object.entries(studySpecs)){
  const defaults={period,source:'close',color:pane?'#40cabb':'#e3a24e',width:2,style:0,active:false,visible:true};
  DEFAULT_IND_CONFIG[key]=defaults;
  INDICATOR_CATALOG_META.push({key,title,cat:pane?'OSCILLATOR':'OVERLAY',author:'GOZI',desc:pane?'Independent study pane':'Price overlay'});
  registerIndicator({id:key,label:title,defaultParams:defaults,
    validate:p=>!period||(Number.isInteger(p.period)&&p.period>=2&&p.period<=500),
    compute:(bars,p)=>studyValues(key,bars,p)});
}
indConfig=loadSavedIndConfig();

function studySettings(key,body,c){
  body.replaceChildren();
  const fields=[
    ...(studySpecs[key][1]?[['period','Period','number']]:[]),
    ...(adjustableSource.has(key)?[['source','Source',['close','open','high','low']]]:[]),
    ['color','Primary line','color'],['width','Width',[1,2,3,4]],['style','Line',['Solid','Dotted','Dashed']]
  ];
  for(const [id,label,type] of fields){
    const row=element(body,'label',label);
    row.className='mini-row';
    const input=element(row,Array.isArray(type)?'select':'input');
    input.dataset.option=id;
    if(Array.isArray(type))type.forEach((t,i)=>input.add(new Option(t,id==='style'?i:t)));
    else input.type=type;
    if(type==='number'){input.min=2;input.max=500;}
    input.value=c[id];
  }
  if(["hma","alma"].includes(key)){
    const ref=element(body,"a","Math reference · Vela");
    ref.href="https://velacharts.dev";ref.target="_blank";ref.rel="noopener noreferrer";
  }
}
function saveStudySettings(c){
  for(const field of document.querySelectorAll('#ind-modal-body [data-option]')){
    const id=field.dataset.option;
    c[id]=id==='period'?Math.max(2,Math.min(500,Math.round(+field.value))):
      ['style','width'].includes(id)?Number(field.value):field.value;
  }
}

const extraStudies=new Map();
function createStudyPane(key){
  const host=document.createElement('div');
  host.className='relative t-bg-panel shrink-0 t-border border-t';
  host.style.cssText='height:110px;min-height:52px;max-height:38vh;resize:vertical;overflow:hidden';
  document.getElementById('pane-macd-wrap').after(host);
  const label=action(host,studySpecs[key][0],()=>openIndSettingsModal(key));
  label.style.cssText='position:absolute;left:8px;top:2px;z-index:2;font-size:11px';
  const chart=LightweightCharts.createChart(host,{...getBaseChartOptions(),localization:{priceFormatter:p=>p.toFixed(2)},handleScale:false,handleScroll:false});
  chart.subscribeCrosshairMove(({time})=>syncStudyPointer(chart,time));
  const sync=r=>{if(r&&host.clientWidth)chart.timeScale().setVisibleLogicalRange(r);};
  const observer=new ResizeObserver(()=>{
    if(host.clientWidth)chart.resize(host.clientWidth,host.clientHeight);
    sync(mainChart.timeScale().getVisibleLogicalRange());
    resizeAllCharts();
  });
  observer.observe(host);
  mainChart.timeScale().subscribeVisibleLogicalRangeChange(sync);
  return {chart,label,sync,lines:[],dispose(){
    mainChart.timeScale().unsubscribeVisibleLogicalRangeChange(sync);
    observer.disconnect();chart.remove();host.remove();resizeAllCharts();
  }};
}
let studyGeneration=0;
function refreshExtraStudies(){
  const token=++studyGeneration;
  const {candles,volume}=currentChartData;
  for(const [key,[title,,pane]] of Object.entries(studySpecs)){
    let view=extraStudies.get(key);
    if(!isIndShown(key)){
      if(view){extraStudies.delete(key);view.dispose();}
      continue;
    }
    if(!view){
      view=pane?createStudyPane(key):{chart:mainChart,lines:[],dispose(){this.lines.forEach(line=>mainChart.removeSeries(line));}};
      extraStudies.set(key,view);
    }
    const config=indConfig[key];
    function paint(benchmark=[]){
      if(token!==studyGeneration)return;
      const values=computeIndicator(key,candles,{...config,volume,benchmark});
      values.forEach((a,i)=>{
        const opts={color:[config.color,'#629cf2','#db7186','#ab8eea'][i],lineStyle:config.style,lineWidth:config.width,priceLineVisible:false,lastValueVisible:false};
        if(!view.lines[i])view.lines[i]=view.chart.addLineSeries(opts);
        else view.lines[i].applyOptions(opts);
        view.lines[i].setData(a.map((value,j)=>Number.isFinite(value)?{time:candles[j].time,value}:{time:candles[j].time}));
      });
      view.values=values;
      const readout=values.map(a=>a.at(-1)?.toFixed(3)??'—').join(' / ');
      if(view.label)view.label.textContent=title+'  '+readout;
      const span=document.getElementById('leg-val-'+key);
      if(span)span.textContent=readout;
      view.sync?.(mainChart.timeScale().getVisibleLogicalRange());
    }
    paint();
    if(key==='relativeIHSG')dataset('charts/IHSG.json').then(data=>paint(data?.[activeChartTF]?.candles||[]));
  }
}
