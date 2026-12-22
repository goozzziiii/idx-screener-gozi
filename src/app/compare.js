// Anchor all visible instruments at the first common observation. Whitespace breaks gaps.
function comparisonRows(calendar,series,benchmark,mode){
  const names=Object.keys(series);
  const maps=new Map(names.map(name=>[name,new Map(series[name].filter(b=>Number.isFinite(b.close)&&b.close>0).map(b=>[b.time,b.close]))]));
  const first=calendar.findIndex(({time})=>names.every(s=>maps.get(s).has(time)));
  if(first<0||!maps.has(benchmark))return null;
  const start=calendar[first].time,ref=maps.get(benchmark);
  const lines=names.map(name=>{
    const values=maps.get(name),base=values.get(start);
    const points=calendar.slice(first).map(({time})=>{
      if(!values.has(time)||!ref.has(time))return {time};
      const ratio=values.get(time)/base,bench=ref.get(time)/ref.get(start);
      return {time,value:mode==='ratio'?100*ratio/bench:mode==='excess'?100*(ratio-bench):mode==='pct'?100*(ratio-1):100*ratio};
    });
    return {name,points};
  });
  return {start,lines};
}
function compareChart(){
  const root=deskNode('compare-pane'),toggle=deskNode('compare-toggle');
  if(root.closePanel)return root.closePanel();
  const {select,block,fmt}=ResearchDesk;
  const all=market.getSymbols().sort(),saved=preferences.read('compare4')||{};
  let benchmark=all.includes(saved.benchmark)?saved.benchmark:'IHSG',mode=saved.mode||'base';
  let names=(saved.names||[]).filter(s=>all.includes(s)).slice(0,5);
  let hidden=new Set(),chart,job=0,timer,scale;
  root.hidden=false;toggle.setAttribute('aria-expanded','true');
  const bar=block(root,'intel-bar');
  const picker=element(bar,'input');picker.placeholder='Add symbol';picker.ariaLabel='Compare symbol';picker.setAttribute('list','compare-symbols');
  const options=element(bar,'datalist');options.id='compare-symbols';
  for(const name of all)options.append(new Option(name,name));
  const add=()=>{
    const s=picker.value.trim().toUpperCase();
    if(!all.includes(s)||names.length>=5)return showToast('Choose a listed symbol · up to five additions');
    if(!names.includes(s))names.push(s);
    hidden.delete(s);picker.value='';draw();
  };
  picker.onkeydown=e=>{if(e.key==='Enter')add();};
  action(bar,'Add',add);
  select(bar,'Comparison mode',{base:'Base 100',pct:'Return %',ratio:'Relative · 100',excess:'Excess · pp'},mode,v=>{mode=v;draw();});
  element(bar,'span','vs');
  select(bar,'Comparison benchmark',Object.fromEntries(all.map(s=>[s,s])),benchmark,v=>{benchmark=v;hidden.delete(v);draw();});
  const legend=block(root,'intel-bar'),plot=block(root,'compare-plot'),status=element(root,'small');
  const resize=new ResizeObserver(()=>{if(chart&&plot.clientWidth)chart.resize(plot.clientWidth,plot.clientHeight);});
  resize.observe(plot);
  function queue(){clearTimeout(timer);timer=setTimeout(draw,130);}
  root.refresh=queue;
  root.closePanel=()=>{
    ++job;clearTimeout(timer);resize.disconnect();scale?.unsubscribeVisibleTimeRangeChange(queue);
    chart?.remove();root.replaceChildren();root.hidden=true;toggle.setAttribute('aria-expanded','false');
    delete root.closePanel;delete root.refresh;resizeWorkspace();
  };
  action(bar,'Close',root.closePanel);
  async function draw(){
    const id=++job,pane=activePaneIdx,{ticker,tf,data}=paneStates[pane];
    const next=chartAt(pane)?.timeScale();
    if(scale!==next){scale?.unsubscribeVisibleTimeRangeChange(queue);scale=next;scale?.subscribeVisibleTimeRangeChange(queue);}
    const range=scale?.getVisibleRange();
    const bars=pane===0?currentChartData?.candles:data?.candles;
    const calendar=(bars||[]).filter(b=>!range||(b.time>=range.from&&b.time<=range.to));
    preferences.write('compare4',{names,mode,benchmark});
    const selected=[...new Set([ticker,benchmark,...names])];
    const visible=selected.filter(s=>s===benchmark||!hidden.has(s));
    status.textContent='Aligning '+tf+'…';
    chart?.remove();chart=null;
    legend.replaceChildren();
    const colors=['#f59e0b','#21b7b1','#987afa','#df5976','#5295ef','#9aaf49','#c48143'];
    const labels=new Map();
    selected.forEach((s,i)=>{
      const btn=action(legend,s,()=>{hidden.has(s)?hidden.delete(s):hidden.add(s);draw();});
      btn.setAttribute('aria-pressed',visible.includes(s));btn.style.color=colors[i];btn.disabled=s===benchmark;
      labels.set(s,btn);
      if(names.includes(s))action(legend,'×',()=>{names=names.filter(n=>n!==s);hidden.delete(s);draw();}).ariaLabel='Remove '+s;
    });
    if(isReplayActive){status.textContent='Comparison paused during replay';return;}
    try{
      const series=Object.fromEntries(await Promise.all(visible.map(async s=>[s,s===ticker?bars:(await Intelligence.history(s))?.[tf]?.candles||[]])));
      if(id!==job)return;
      // Period-end labels can be later than the underlying daily observation.
      if(tf!=='1d')for(const name of visible){
        const through=market.getSnapshot(name)?.last_date;
        series[name]=series[name].filter(bar=>through&&bar.time<=through);
      }
      const result=comparisonRows(calendar,series,benchmark,mode);
      if(!result||result.lines.some(l=>l.points.filter(p=>p.value!=null).length<2))throw Error('Two aligned observations required. Change range or instruments.');
      chart=LightweightCharts.createChart(plot,{width:plot.clientWidth,height:plot.clientHeight,
        layout:{background:{color:'transparent'},textColor:getComputedStyle(root).color,fontSize:10},
        grid:{vertLines:{visible:false},horzLines:{color:'#8882'}},handleScale:false,handleScroll:false});
      for(const {name,points} of result.lines){
        const options={color:colors[selected.indexOf(name)],lineWidth:2,priceLineVisible:false,lastValueVisible:false};
        let segment=[];
        for(const point of [...points,{}]){
          if(point.value!=null)segment.push(point);
          else if(segment.length){
            chart.addLineSeries(options).setData(segment);
            segment=[];
          }
        }
        labels.get(name).textContent=name+' '+fmt(points.at(-1).value);
      }
      chart.timeScale().fitContent();
      status.textContent=tf.toUpperCase()+' · '+result.start+' – '+calendar.at(-1).time+' · price only · supplied basis · gaps omitted · periods beyond daily cutoff omitted';
    }catch(e){if(id===job)status.textContent=e.message;}
  }
  resizeWorkspace();queue();
}
if(typeof module!=='undefined')module.exports=comparisonRows;
