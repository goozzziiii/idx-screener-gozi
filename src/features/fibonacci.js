const baseRatios = [0,0.236,0.382,0.5,0.618,0.786,1];
const legacyRatios = JSON.parse(localStorage.getItem('gozi_default_fib_levels_v1')) || baseRatios;
const fibDefaults = {
  levels:baseRatios, reverse:false, fill:false, fillOpacity:12, priceLabels:true, percentLabels:true,
  extendLeft:false, extendRight:false, width:1.5, dash:'4 3', opacity:100, color:'#fb8b1e'
};
function fibLevels(obj) {
  return (obj.levels || legacyRatios).map(row=>typeof row==='number' ? {ratio:row,enabled:true} : row);
}
function fibTemplate(obj) {
  return structuredClone(Object.fromEntries(Object.keys(fibDefaults).map(k=>[k,obj[k]])));
}
function validLevels(obj) {
  return obj.levels.some(l=>l.enabled) &&
    obj.levels.every(l=>Number.isFinite(l.ratio)) &&
    new Set(obj.levels.map(l=>l.ratio)).size===obj.levels.length;
}
const extensionDefaults={...fibDefaults,levels:[0,.382,.618,1,1.272,1.618,2.618],extendRight:true};
function setupFib(obj,tabs) {
  const defaults=obj.type==='extension'?extensionDefaults:fibDefaults;
  const levels = fibLevels(obj);
  for (const [key,value] of Object.entries(defaults)) obj[key] ??= value;
  obj.levels = levels;
  const templates = preferences.read('fibTemplates') || {};
  const draft = {name:'',saveDefault:false};
  tabs.Levels = body=>{
    function refresh() {
      body.replaceChildren();
      tabs.Levels(body);
    }
    for (const level of obj.levels) {
      const row=element(body,'div');
      row.className='fib-row';
      const controls={...level,color:level.color || obj.color};
      fields(row,controls,[['enabled','On'],['ratio','Ratio','number',{step:'any',min:-100,max:100}],
        ['color','Color','color']],key=>{level[key]=controls[key];});
      action(row,'−',()=>{
        obj.levels.splice(obj.levels.indexOf(level),1);
        refresh();
      }).title='Remove level';
    }
    action(body,'+ Add level',()=>{
      obj.levels.push({ratio:Math.max(0,...obj.levels.map(l=>l.ratio))+0.25,enabled:true});
      refresh();
    });
    fields(body,obj,[['reverse','Reverse'],['fill','Background fill'],
      ['fillOpacity','Fill opacity %','number',{min:0,max:100}],
      ['priceLabels','Prices'],['percentLabels','Percentages']]);
  };
  tabs.Templates = body=>{
    function apply(template) {
      Object.assign(obj,structuredClone(template));
      obj.levels=fibLevels(obj);
      feedback.textContent='Loaded. Review Levels and Apply.';
    }
    action(body,'Reset defaults',()=>apply(defaults));
    action(body,'Extended',()=>apply({...fibDefaults,levels:[0,.382,.5,.618,.705,.786,1,1.272,1.618]}));
    for (const [name,template] of Object.entries(templates)) action(body,name,()=>apply(template));
    const feedback=element(body,'p');
    fields(body,draft,[['name','Save template on Apply','text',{maxLength:40}],['saveDefault','Save as default']]);
  };
  return ()=>{
    if (draft.saveDefault) preferences.write(obj.type==='extension'?'extensionDefault':'fibDefault',fibTemplate(obj));
    const name=draft.name.trim();
    if (name) preferences.write('fibTemplates',{...templates,[name]:fibTemplate(obj)});
  };
}
function fibMarkup(obj,first,last,width) {
  const left=obj.extendLeft?0:Math.min(first.x,last.x);
  const right=obj.extendRight?width:Math.max(first.x,last.x);
  const rows=fibLevels(obj).filter(l=>l.enabled).map(level=>{
    const price=obj.type==='extension'
      ? extensionPrice(obj.p1.price,obj.p2.price,obj.p3.price,level.ratio,obj.reverse)
      : fibPrice(obj.p1.price,obj.p2.price,level.ratio,obj.reverse);
    return {...level,price,color:level.color||obj.color,y:candleSeries.priceToCoordinate(price)};
  }).filter(l=>Number.isFinite(l.y)).sort((a,b)=>a.y-b.y);
  let result='';
  for (const [i,row] of rows.entries()) {
    const {price,y,color,ratio}=row;
    if (obj.fill && i>0) {
      const above=rows[i-1].y;
      result+=`<rect x="${left}" y="${above}" width="${right-left}" height="${y-above}" fill="${color}" fill-opacity="${obj.fillOpacity/100}"/>`;
    }
    const pos=`x1="${left}" y1="${y}" x2="${right}" y2="${y}"`;
    const label=[obj.percentLabels!==false && Number((ratio*100).toFixed(4))+'%',
      obj.priceLabels!==false && chartPrice(price)].filter(Boolean).join(' · ');
    result+=`<line ${pos} stroke="transparent" stroke-width="10"/>
      <line ${pos} stroke="${color}" stroke-width="${obj.width}" stroke-dasharray="${obj.dash || 'none'}"/>
      <text x="${left+4}" y="${y-3}" fill="${color}" font-size="10">${label}</text>`;
  }
  return result;
}
