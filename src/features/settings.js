function chartDefaults() {
  return {
    body:true, wick:true, previous:false, precision:'0', zone:'Asia/Jakarta',
    symbol:false, timeframe:false, ohlc:true, change:true, percent:true, volume:true, legend:true,
    mode:'0', auto:true, line:true, labels:true, prior:false, extremes:false, top:20, bottom:10,
    cross:'0', crossColor:'#fb8b1e', crossStyle:'2', crossWidth:'1',
    background:isDark?'#0d1117':'#f5f7fa', ink:isDark?'#a4afbd':'#475569',
    horizontal:true, vertical:true, grid:9, size:12, watermark:true
  };
}
const settingsKey = () => isDark ? 'chartDark' : 'chartLight';
let chartStyle = {...chartDefaults(), ...preferences.read(settingsKey())};
const extraLines = new WeakMap();
function chartPrice(price) {
  const digits = Number(chartStyle.precision);
  return price.toLocaleString('id-ID', {minimumFractionDigits:digits, maximumFractionDigits:digits});
}
function updateStatus(time) {
  const bars = currentChartData?.candles;
  if (!bars?.length) return;
  const index = time ? bars.findIndex(b => b.time === time) : bars.length - 1;
  const bar = bars[index];
  if (!bar) return;
  const prev = bars[index-1]?.close;
  const s = chartStyle;
  for (const key of ['open','high','low','close']) {
    const label = document.getElementById('leg-'+key[0]);
    label.textContent = chartPrice(bar[key]);
    label.parentElement.hidden = !s.ohlc;
  }
  const diff = bar.close - prev;
  const volume = currentChartData.volume?.find(row=>row.time===bar.time)?.value;
  document.getElementById('status-info').textContent = [
    time && bar.time,
    s.symbol && currentTicker,
    s.timeframe && activeChartTF.toUpperCase(),
    s.change && prev && 'Δ '+chartPrice(diff),
    s.percent && prev && (100*diff/prev).toFixed(2)+'%',
    s.volume && volume != null && 'Vol '+volume.toLocaleString('id-ID')
  ].filter(Boolean).join('  ');
  document.getElementById('active-indicators-legend').style.display = s.legend ? '' : 'none';
  // Daily bars are exchange dates. Only convert the actual snapshot timestamp.
  const stamp = screenerData?.last_updated?.replace(' ','T').replace(' WIB','+07:00');
  if (!time && stamp && Number.isFinite(Date.parse(stamp))) {
    document.getElementById('last-updated').title = dailySource()+' · File timestamp '+new Date(stamp).toLocaleString('id-ID',
      {timeZone:s.zone, timeZoneName:'short'});
  }
}
function stylePane(index, paint = appearance) {
  const chart = index ? subChartsMulti[index]?.chart : mainChart;
  if (!chart) return;
  const series = index ? subChartsMulti[index].cSeries : candleSeries;
  const bars = (index ? paneStates[index].data : currentChartData)?.candles || [];
  const s = chartStyle;
  const axis = {visible:s.cross !== 'off',labelVisible:s.cross !== 'off',color:s.crossColor,
    width:+s.crossWidth,style:+s.crossStyle};
  const color = s.ink + Math.round(255*s.grid/100).toString(16).padStart(2,'0');
  chart.applyOptions({
    layout:{background:{color:s.background},textColor:s.ink,fontSize:s.size},
    grid:{horzLines:{visible:s.horizontal,color},vertLines:{visible:s.vertical,color}},
    crosshair:{mode:s.cross === '1'?1:0,vertLine:{...axis},horzLine:{...axis}},
    localization:{priceFormatter:chartPrice},
    rightPriceScale:{mode:+s.mode,autoScale:s.auto,scaleMargins:{top:s.top/100,bottom:s.bottom/100}}
  });
  const body = up => s.body ? paint[up?'bodyUp':'bodyDown'] : 'transparent';
  series.applyOptions({upColor:body(true),downColor:body(false),wickVisible:s.wick,
    wickUpColor:paint.wickUp,wickDownColor:paint.wickDown,borderVisible:paint.showBorder,
    borderUpColor:paint.bdrUp,borderDownColor:paint.bdrDown,priceLineVisible:s.line,
    lastValueVisible:s.labels,priceFormat:{type:'price',precision:+s.precision,minMove:10**(-s.precision)}});
  if (bars.length) {
    series.setData(!s.previous ? bars : bars.map((bar,i) => {
      const up = bar.close >= (bars[i-1]?.close ?? bar.open);
      return {...bar,color:body(up),wickColor:up?paint.wickUp:paint.wickDown,borderColor:up?paint.bdrUp:paint.bdrDown};
    }));
  }
  for (const line of extraLines.get(series) || []) series.removePriceLine(line);
  const lines = [];
  function level(title, price) {
    lines.push(series.createPriceLine({title,price,color:s.ink,lineWidth:1,lineStyle:2,axisLabelVisible:s.labels}));
  }
  if (s.prior && bars.length>1) level('Prev',bars.at(-2).close);
  if (s.extremes && bars.length) {
    level('High', Math.max(...bars.map(b=>b.high)));
    level('Low', Math.min(...bars.map(b=>b.low)));
  }
  extraLines.set(series,lines);
  document.getElementById('wm-ticker-'+index).parentElement.style.visibility = s.watermark?'':'hidden';
  if (!index) updateStatus();
  syncQuote();
}
function refreshStyle(paint) {
  for (const i of [0,1,2,3]) stylePane(i,paint);
  renderAllOverlays();
}
function openChartSettingsModal() {
  const before = chartStyle;
  const beforeRange = mainChart.timeScale().getVisibleLogicalRange();
  let draft = {...before,...appearance};
  const range = {min:0,max:45};
  const groups = {
    Symbol:[
      ['body','Candle body'],['bodyUp','Bullish','color'],['bodyDown','Bearish','color'],
      ['showBorder','Border'],['bdrUp','Border ↑','color'],['bdrDown','Border ↓','color'],
      ['wick','Wick'],['wickUp','Wick ↑','color'],['wickDown','Wick ↓','color'],
      ['previous','Color by previous close'],['precision','Decimals',{0:'0 · IDX',1:'1',2:'2'}],
      ['zone','Update timezone',{'Asia/Jakarta':'WIB · Jakarta',UTC:'UTC'}]
    ],
    'Status line':[['symbol','Symbol'],['timeframe','Timeframe'],['ohlc','OHLC'],['change','Change'],
      ['percent','Change %'],['volume','Volume'],['legend','Indicator legends']],
    'Scales and lines':[['mode','Price scale',{0:'Linear',1:'Logarithmic'}],['auto','Auto scale'],
      ['line','Price line'],['labels','Price labels'],['prior','Previous close'],['extremes','History high / low'],
      ['top','Top margin %','number',range],['bottom','Bottom margin %','number',range],
      ['cross','Crosshair',{0:'Normal',1:'Magnet',off:'Hidden'}]],
    Canvas:[['background','Background','color'],['horizontal','Horizontal grid'],['vertical','Vertical grid'],
      ['grid','Grid opacity %','range'],['size','Font size','number',{min:9,max:20}],['ink','Text','color'],
      ['crossColor','Crosshair','color'],['crossStyle','Line style',{0:'Solid',1:'Dotted',2:'Dashed'}],
      ['crossWidth','Line width',{1:'1',2:'2',3:'3'}],['watermark','Watermark']]
  };
  function preview() {
    chartStyle = Object.fromEntries(Object.keys(chartDefaults()).map(k=>[k,draft[k]]));
    refreshStyle(draft);
  }
  const tabs = Object.fromEntries(Object.entries(groups).map(([name,schema])=>[name, parent=>{
    if (name === 'Symbol') {
      const presets = getAllAppearancePresets();
      fields(parent,{preset:''},[['preset','Candle preset',{'':'Custom',...Object.fromEntries(Object.keys(presets).map(n=>[n,n]))}]],()=>{
        Object.assign(draft,presets[parent.querySelector('select').value]);
        ui.render();
        preview();
      });
    }
    fields(parent,draft,schema,preview);
  }]));
  const ui = editor('chart-settings-modal','Chart settings',tabs,()=>{
    preview();
    for (const k of Object.keys(appearance)) appearance[k] = draft[k];
    localStorage.setItem('gozi_bbg_appearance_v3',JSON.stringify(appearance));
    preferences.write(settingsKey(),chartStyle);
    syncAppearanceInputs();
    recomputeIndicators();
  },()=>{chartStyle=before;refreshStyle();
    if (beforeRange) mainChart.timeScale().setVisibleLogicalRange(beforeRange);});
  action(ui.tools,'Reset defaults',()=>{
    draft = {...chartDefaults(),...DEFAULT_APPEARANCE_PRESETS['GOZI Graphite']};
    ui.render();
    preview();
  });
}
