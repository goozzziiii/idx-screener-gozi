let shapeCache;
function shapeOverlay(){
  const c={...patternDefaults,...indConfig.autoPattern},bars=currentChartData.candles;
  if(shapeCache?.bars!==bars||shapeCache.config!==JSON.stringify(c)){
    shapeCache={bars,config:JSON.stringify(c),items:(validSwingSeries(bars)?detectShapes(bars,swingLevels(bars,c),c):[])
      .sort((a,b)=>b.points.at(-1).index-a.points.at(-1).index||b.points.length-a.points.length)};
  }
  let svg='',count=0,left=bars.length;
  for(const p of shapeCache.items){
    const end=p.points.at(-1);
    if(end.index>=left||p.score<c.minScore||c.family!=='All'&&p.family!==c.family||
       c.direction!=='Both'&&p.dir!==(c.direction==='Bullish'?1:-1)||
       !(p.state==='FORMING'&&c.showForming||p.state==='CONFIRMED'&&c.showConfirmed))continue;
    const x=i=>mainChart.timeScale().logicalToCoordinate(i),y=v=>candleSeries.priceToCoordinate(v);
    const color=p.dir>0?c.bullColor:p.dir<0?c.bearColor:'#72adf7';
    if(!/^#[0-9a-f]{6}$/i.test(color)||x(end.index)==null)continue;
    for(const path of [p.points,...p.edges]){
      const coords=path.map(a=>[x(a.index),y(a.price)].join(',')).join(' ');
      svg+='<polyline points="'+coords+'" fill="none" stroke="'+color+'" stroke-width="1.6" stroke-dasharray="'+(p.state==='FORMING'?'4 3':'none')+'"/>';
    }
    svg+='<text data-pattern="auto" x="'+x(end.index)+'" y="'+(y(end.price)-14*end.type)+'" text-anchor="end" fill="'+color+'" font-size="11" stroke="var(--bg-panel)" stroke-width="3" paint-order="stroke">'+p.name+' · '+p.state+' · '+p.score+'</text>';
    left=p.points[0].index;
    if(++count>=c.limit)break;
  }
  return svg;
}
function shapeSettings(body,c){
  proFields(body,[['legacy','Legacy snapshot only','checkbox'],['family','Family',['All','Reversal','Continuation','Geometry']],
    ['direction','Direction',['Both','Bullish','Bearish']],['percent','Swing %',[.1,40,.1]],
    ['tolerance','Touch tolerance',[.001,.12,.001]],['minScore','Min fit',[0,100,1]],
    ['limit','Max overlays',[1,8,1]],['showForming','Forming','checkbox'],
    ['showConfirmed','Confirmed','checkbox'],['bullColor','Bullish','color'],['bearColor','Bearish','color']
  ],{...patternDefaults,...c});
}
