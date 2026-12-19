const proHarmonicDefaults={family:'All',direction:'Both',percent:4,atr:0,minBars:1,maxBars:100,
  showPrzPrices:true,showTP1:true,showTP2:true,showTP3:true,targetColor:'#359fc8',targetStyle:'Dashed',
  showForming:true,showConfirmed:true,showInvalidated:false,showRatios:true,zigzag:false,opacity:10,limit:3,lookback:250};
Object.assign(DEFAULT_IND_CONFIG.autoHarmonic,proHarmonicDefaults);
indConfig.autoHarmonic={...proHarmonicDefaults,...indConfig.autoHarmonic};
let harmonicCache,selectedHarmonic='';
function proScan(){
  const cfg={...proHarmonicDefaults,...indConfig.autoHarmonic},bars=currentChartData.candles;
  const key=[cfg.percent,cfg.atr,cfg.minBars,cfg.maxBars,cfg.fibTol].join('/');
  if(harmonicCache?.bars===bars&&harmonicCache.key===key)return harmonicCache;
  const stream=harmonicStream(cfg);
  if(validSwingSeries(bars))bars.forEach(stream.push);
  return harmonicCache={key,bars,stream,items:[...stream.results.values()].reverse()};
}
function proItems(){
  const c={...proHarmonicDefaults,...indConfig.autoHarmonic};
  const {bars,items}=proScan();
  return items.filter(p=>(c.family==='All'||c.family===p.name)&&(c.direction==='Both'||c.direction===p.direction)
    && p.score>=c.minScore&&p.anchors.at(-1).index>=bars.length-c.lookback
    && (p.state==='CONFIRMED'?c.showConfirmed:['EXPIRED','INVALIDATED'].includes(p.state)?c.showInvalidated:c.showForming));
}
function proFields(body,fields,config){
  body.replaceChildren();
  for(const [key,title,type] of fields){
    const row=element(body,'label',title);
    row.className='mini-row';
    const select=Array.isArray(type)&&typeof type[0]==='string';
    const input=element(row,select?'select':'input');
    input.dataset.pro=key;
    if(select)type.forEach(opt=>input.add(new Option(opt,opt)));
    else if(Array.isArray(type)){
      input.type='number';[input.min,input.max,input.step]=type;
    }else input.type=type;
    if(type==='checkbox')input.checked=config[key];
    else input.value=config[key];
  }
}
function saveProFields(c){
  for(const el of document.querySelectorAll('#ind-modal-body [data-pro]')){
    const val=el.type==='number'?Math.max(+el.min,Math.min(+el.max,+el.value)):el.type==='checkbox'?el.checked:el.value;
    c[el.dataset.pro]=el.step==='1'?Math.round(val):val;
  }
}
function harmonicSettings(body,config){
  proFields(body,[
    ['family','Pattern',['All',...Object.keys(harmonicRules)]],['direction','Direction',['Both','Bullish','Bearish']],
    ['percent','Swing %',[.1,40,.1]],['atr','ATR × (0 uses %)',[0,10,.1]],
    ['minBars','Min leg bars',[1,20,1]],['maxBars','Expiry / max leg',[2,300,1]],
    ['fibTol','Ratio tolerance',[.005,.15,.005]],['minScore','Min conformity',[0,100,1]],
    ['limit','Overlay limit',[1,12,1]],['lookback','History bars',[10,2000,1]],
    ['showForming','Forming / reached','checkbox'],['showConfirmed','Confirmed','checkbox'],
    ['showInvalidated','Invalid / expired','checkbox'],['showPrz','Reversal zone','checkbox'],
    ['showPrzPrices','Show PRZ Price Labels','checkbox'],
    ['showTargets','Reference levels (targets & invalidation)','checkbox'],
    ['showTP1','Show TP1','checkbox'],['showTP2','Show TP2','checkbox'],['showTP3','Show TP3','checkbox'],
    ['targetColor','Target line color','color'],['targetStyle','Target line style',['Solid','Dashed','Dotted']],
    ['showRatios','Ratios','checkbox'],['zigzag','ZigZag','checkbox'],
    ['bullColor','Bullish','color'],['bearColor','Bearish','color'],['przColor','PRZ','color'],['opacity','Fill %',[0,60,1]]
  ],{...proHarmonicDefaults,...config});
}
// The overlay already appends the projected endpoint until confirmation.
function harmonicTargets(points){
  const completion=points.at(-1).price,previous=points.at(-2).price;
  return [33,66,100].map((percent,i)=>({
    id:'TP'+(i+1),percent,price:completion+(percent/100)*(previous-completion)
  }));
}
function harmonicOverlay(){
  const cfg={...proHarmonicDefaults,...indConfig.autoHarmonic};
  const x=i=>mainChart.timeScale().logicalToCoordinate(i),y=p=>candleSeries.priceToCoordinate(p);
  const coords=p=>[x(p.index),y(p.price)].join(',');
  let svg='';
  if(cfg.zigzag)svg+='<polyline points="'+proScan().stream.streams[0].confirmed.map(coords).join(' ')+'" fill="none" stroke="currentColor" opacity=".4"/>';
  const right=document.getElementById('auto-drawing-svg').clientWidth-mainChart.priceScale('right').width()-5;
  const drawn=[];
  const items=proItems().sort((a,b)=>Number(b.id===selectedHarmonic)-Number(a.id===selectedHarmonic));
  for(const p of items){
    const points=p.anchors.slice(),last=points.at(-1),zone=p.prz;
    if(drawn.some(([start,end])=>last.index>start&&points[0].index<end))continue;
    const confirmed=p.state==='CONFIRMED',active=p.id===selectedHarmonic;
    const ink=p.direction==='Bullish'?cfg.bullColor:cfg.bearColor;
    const col=/^#[0-9a-f]{6}$/i.test(ink)?ink:'#fb8b1e';
    if(!confirmed)points.push({price:zone.projected,index:last.index+Math.max(3,Math.round((last.index-points.at(-2).index)*.8))});
    const end=points.at(-1),ex=x(end.index),ey=y(end.price);
    if(ex==null||ey==null)continue;
    drawn.push([points[0].index,end.index]);
    svg+='<g font-size="10" font-weight="600" fill="'+col+'">';
    for(const tri of [points.slice(0,3),points.slice(-3)])svg+='<polygon points="'+tri.map(coords).join(' ')+'" opacity="'+cfg.opacity/100+'"/>';
    svg+='<polyline points="'+points.map(coords).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+(active?3:1.6)+'" stroke-dasharray="'+(confirmed?'none':'5 3')+'"/>';
    const dy=p.direction==='Bullish'?1:-1;
    const priceLabel=(id,text,py,color)=>{
      const left=ex+76+text.length*6.5>right;
      const tx=left?ex-16:ex+76;
      return `<text data-level="${id}" x="${tx}" y="${py}" text-anchor="${left?'end':'start'}" fill="${color}" stroke="var(--bg-panel)" stroke-width="3" paint-order="stroke">${text}</text>`;
    };
    if(cfg.showPrz){
      const zoneColor=/^#[0-9a-f]{6}$/i.test(cfg.przColor)?cfg.przColor:col;
      const top=y(zone.high),bottom=y(zone.low);
      svg+='<rect x="'+(ex-9)+'" y="'+top+'" width="78" height="'+Math.max(2,bottom-top)+'" stroke="'+zoneColor+'" fill="'+zoneColor+'" fill-opacity=".15"/>';
      if(cfg.showPrzPrices){
        svg+=priceLabel('high',chartPrice(zone.high),top-2,zoneColor);
        svg+=priceLabel('low',chartPrice(zone.low),bottom+10,zoneColor);
      }
    }
    if(cfg.showTargets){
      svg+='<path d="M'+ex+' '+y(zone.invalidation)+'h64" stroke="'+col+'" stroke-dasharray="2 3"/>';
      const color=/^#[0-9a-f]{6}$/i.test(cfg.targetColor)?cfg.targetColor:col;
      const dash=cfg.targetStyle==='Solid'?'none':cfg.targetStyle==='Dotted'?'1 3':'5 3';
      for(const {id,percent,price} of harmonicTargets(points)){
        if(!cfg['show'+id])continue;
        const py=y(price);
        if(py==null||ex>=right)continue;
        svg+=`<line data-target="${id}" x1="${ex}" x2="${Math.min(ex+70,right)}" y1="${py}" y2="${py}" stroke="${color}" stroke-width="1" stroke-dasharray="${dash}"/>`;
        svg+=priceLabel(id,id+' '+percent+'% · '+chartPrice(price),py+3,color);
      }
    }
    const label=(a,b,t)=>'<text x="'+a+'" y="'+b+'" text-anchor="middle" stroke="var(--bg-panel)" stroke-width="3" paint-order="stroke">'+t+'</text>';
    points.forEach((a,i)=>{
      svg+=label(x(a.index),y(a.price)+((points.length-i)%2?dy:-dy)*13,p.labels[i]);
      if(i>=2&&cfg.showRatios)svg+=label((x(a.index)+x(points[i-1].index))/2,(y(a.price)+y(points[i-1].price))/2-5,p.ratios[i-2].value.toFixed(3));
    });
    svg+=label(ex,ey+dy*29,p.name+' · '+p.state+' · '+p.score)+'</g>';
    if(drawn.length>=cfg.limit)break;
  }
  return svg;
}
function harmonicExplorer(){
  const panel=harmonicPanel;
  panel.hidden=!isIndShown('autoHarmonic')||activePaneIdx!==0;
  if(panel.hidden||!currentChartData){panel.remove();return;}
  if(!panel.isConnected)infoHead.header.after(panel);
  const list=panel.lastElementChild;
  list.replaceChildren();
  const rows=proItems();
  action(list,'Properties',()=>openIndSettingsModal('autoHarmonic'));
  if(!rows.length)element(list,'p','No matches in this range');
  for(const p of rows.slice(0,40)){
    const btn=action(list,'',()=>{
      selectedHarmonic=p.id;
      mainChart.timeScale().setVisibleLogicalRange({from:p.anchors[0].index-10,to:p.anchors.at(-1).index+24});
      harmonicExplorer();renderAllOverlays();
    });
    btn.setAttribute('aria-pressed',String(selectedHarmonic===p.id));
    element(btn,'strong',p.name+' · '+activeChartTF.toUpperCase()+' · '+p.score+'/100');
    element(btn,'span',p.direction+' · '+p.state);
    element(btn,'small','Detected '+p.detectedAt+' · confirmed '+(p.confirmedAt||'—'));
    element(btn,'span','PRZ '+p.prz.low.toFixed(2)+' – '+p.prz.high.toFixed(2));
    element(btn,'small',p.state==='CONFIRMED'?'Observed / rule':'Projected completion / rule');
    for(const r of p.ratios)element(btn,'small',r.label+' '+r.value.toFixed(3)+' / '+[...new Set(r.band)].join('–'));
    element(btn,'small',Object.entries(p.parts).map(([k,v])=>k+' '+Math.round(v*100)).join(' · '));
  }
}
const harmonicPanel=document.createElement('details');
harmonicPanel.id='harmonic-explorer';
harmonicPanel.open=preferences.read('harmonicOpen')!==false;
harmonicPanel.ontoggle=()=>preferences.write('harmonicOpen',harmonicPanel.open);
harmonicPanel.hidden=true;
element(harmonicPanel,'summary','Harmonic Explorer');
element(harmonicPanel,'div');
