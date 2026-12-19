// Each pane uses the same candle timeline. Values come from rendered series.
const studyKeys=['rsi','stoch','macd'];
const studyWrap=key=>document.getElementById('pane-'+key+'-wrap');
let studies=[],movingStudyPointer=false;
let indexedBars,studyIndex;
function studyBarIndex(bars,time) {
  if(!time) return bars.length-1;
  if(indexedBars!==bars) {
    indexedBars=bars;
    studyIndex=new Map(bars.map((bar,i)=>[bar.time,i]));
  }
  return studyIndex.get(time) ?? -1;
}

function refreshStudyHeaders() {
  for(const key of studyKeys) {
    const wrap=studyWrap(key);
    wrap.previousElementSibling.classList.toggle('hidden',!isPaneVisible(key)||wrap.classList.contains('folded'));
  }
  const {fast,slow,sig}=indConfig.macd;
  studyWrap('macd').firstElementChild.firstElementChild.textContent='MACD ('+[fast,slow,sig].join(',')+')';
}
function wireOscillators() {
  studies=[
    {key:'rsi',chart:rsiChart,series:[rsiSeries,rsiMaSeries],labels:['','MA']},
    {key:'stoch',chart:stochChart,series:[stochKSeries,stochDSeries],labels:['K','D']},
    {key:'macd',chart:macdChart,series:[macdLineSeries,macdSigSeries,macdHistSeries],labels:['L','S','H']}
  ];
  for(const {key,chart} of studies) {
    const wrap=studyWrap(key),header=wrap.firstElementChild,grip=wrap.previousElementSibling;
    const title=key.toUpperCase();
    header.classList.add('study-header');
    const fold=action(header,'',()=>setFold(!wrap.classList.contains('folded')));
    header.prepend(fold);
    function setFold(closed,initial=false) {
      wrap.classList.toggle('folded',closed);
      fold.textContent=closed?'▸':'▾';
      fold.title=(closed?'Expand ':'Collapse ')+title;
      fold.ariaLabel=fold.title;
      fold.setAttribute('aria-expanded',String(!closed));
      if(initial) return;
      preferences.write('fold_'+key,closed);
      refreshStudyHeaders();
      resizeWorkspace();
    }
    setFold(preferences.read('fold_'+key)===true,true);
    grip.tabIndex=0;
    grip.setAttribute('role','separator');
    grip.ariaLabel='Resize '+title;
    grip.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      wrap.style.height=Math.min(280,Math.max(58,wrap.clientHeight+(e.key==='ArrowUp'?8:-8)))+'px';
      preferences.write(wrap.id,wrap.offsetHeight);
      resizeWorkspace();
    };
    const buttons=[...header.querySelectorAll('button')].slice(1);
    for(const [i,label] of ['Hide','Settings','Remove'].entries()) {
      buttons[i].textContent=['−','⚙','×'][i];
      buttons[i].title=buttons[i].ariaLabel=label+' '+title;
      if(i===1) decorateAction(buttons[i],'properties','Settings '+title);
    }
    chart.subscribeCrosshairMove(({time})=>syncStudyPointer(chart,time));
  }
  refreshStudyHeaders();
}
function syncStudyPointer(source,time) {
  const bars=currentChartData?.candles;
  if(movingStudyPointer || !bars?.length) return;
  movingStudyPointer=true;
  try {
    const index=studyBarIndex(bars,time);
    const bar=bars[index];
    if(source!==mainChart) {
      updateStatus(time);
      if(time && bar) mainChart.setCrosshairPosition(bar.close,time,candleSeries);
      else mainChart.clearCrosshairPosition();
      syncPointer(0,time);
    }
    for(const [key,view] of extraStudies){
      if(!view.label||!view.values)continue;
      const values=view.values.map(line=>line[index]);
      view.label.textContent=studySpecs[key][0]+'  '+values.map(v=>v?.toFixed(3)??'—').join(' / ');
      if(view.chart===source)continue;
      if(time&&Number.isFinite(values[0]))view.chart.setCrosshairPosition(values[0],time,view.lines[0]);
      else view.chart.clearCrosshairPosition();
    }
    for(const {key,chart,series,labels} of studies) {
      if(!isPaneVisible(key)) continue;
      const values=series.map(s=>{
        const point=index>=0?s.dataByIndex(index):null;
        return point?.time===bar?.time?point?.value:null;
      });
      if(key==='rsi' && !indConfig.rsi.showMa) values.pop();
      document.getElementById('pane-'+key+'-val').textContent=values.map((v,i)=>
        (labels[i]?labels[i]+' ':'')+(Number.isFinite(v)?v.toFixed(2):'—')).join('  ');
      if(chart===source || studyWrap(key).classList.contains('folded')) continue;
      if(time && Number.isFinite(values[0])) chart.setCrosshairPosition(values[0],time,series[0]);
      else chart.clearCrosshairPosition();
    }
  } finally {movingStudyPointer=false;}
}
