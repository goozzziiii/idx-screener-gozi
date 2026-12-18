// Manual labels and comparison guides only. No pattern classification or signals.
const manualPatterns={
  xabcd:{labels:'XABCD',templates:{custom:'XABCD',gartley:'Gartley · AD/XA 0.786',bat:'Bat · AD/XA 0.886',butterfly:'Butterfly · AD/XA 1.27',crab:'Crab · AD/XA 1.618'}},
  abcd:{labels:'ABCD',templates:{custom:'ABCD',equal:'AB=CD · CD/AB 1',extended:'Extended · CD/AB 1.27'}}
};
function addPatternAnchor(point,list,id) {
  const type=activeDrawTool, pattern=manualPatterns[type];
  pendingPoint??=[];
  pendingPoint.push(point);
  if(pendingPoint.length<pattern.labels.length) {
    document.getElementById('draw-hint-text').textContent=pattern.labels+' · Place '+pattern.labels[pendingPoint.length];
    renderDrawings();
    return;
  }
  const item={type,id,color:defaultDrawColor,width:1.5,dash:'',pattern:'custom',showRatios:true};
  pendingPoint.forEach((p,i)=>item[anchorKeys[i]]=p);
  list.push(item);
  createDrawing(list);
  setDrawTool('cursor');
  selectDrawing(id);
}

// Append after the other SVG markup so event handlers survive legacy innerHTML writes.
function paintPattern(item,anchors,preview=false) {
  const pattern=manualPatterns[item.type], points=anchors.map(chartCoordToPixel);
  if(!points.length || points.some(p=>!p) || (!preview && points.length!==pattern.labels.length)) return;
  function shape(parent,tag,attrs,text='') {
    const node=document.createElementNS(svgCanvas.namespaceURI,tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    node.textContent=text;parent.append(node);return node;
  }
  const selected=!preview && item.id===selectedDrawId;
  const group=shape(svgCanvas,'g',{'pointer-events':'none',class:selected?'chosen':''});
  if(!preview) group.dataset.object=item.id;
  const interactive=!preview && activeDrawTool==='cursor';
  function hit(node,mode) {
    if(!interactive) return;
    node.style.pointerEvents=mode==='move'?'stroke':'all';
    node.style.cursor=mode==='move'?'move':'grab';
    node.onpointerdown=e=>handleObjPointerDown(e,item.id,mode);
  }
  const path=points.map(p=>[p.x,p.y]).join(' ');
  const color=item.color;
  const label=(x,y,text)=>shape(group,'text',{x,y,fill:color,'font-size':11,'text-anchor':'middle',
    stroke:'var(--bg-main)','stroke-width':3,'paint-order':'stroke'},text);
  if(!preview) {
    for(const tri of [points.slice(0,3),points.slice(-3)]) {
      shape(group,'polygon',{points:tri.map(p=>[p.x,p.y]).join(' '),fill:color,'fill-opacity':.09});
    }
    const {orientation,ratios}=harmonicGeometry(anchors.map(p=>p.price));
    const byLetter=letter=>points[pattern.labels.indexOf(letter)];
    if(item.showRatios!==false) {
      for(const [key,value] of Object.entries(ratios)){
        const a=byLetter(key[0]),b=byLetter(key[1]);
        label((a.x+b.x)/2,(a.y+b.y)/2+(key==='AD/XA'?16:-6),key+' '+(value==null?'—':value.toFixed(3)));
      }
    }
    if(item.showLabel!==false) {
      const d=points.at(-1);
      const title=(pattern.templates[item.pattern]||pattern.labels)+' · '+orientation;
      const center=Math.max(112,Math.min(svgCanvas.clientWidth-112,d.x));
      label(center,Math.max(14,Math.min(svgCanvas.clientHeight-5,d.y+(orientation==='Bullish'?35:-30))),title);
    }
  }
  hit(shape(group,'polyline',{points:path,stroke:'transparent','stroke-width':14,fill:'none'}),'move');
  shape(group,'polyline',{points:path,stroke:color,'stroke-width':item.width||1.5,'stroke-dasharray':item.dash||'none',fill:'none'});
  points.forEach(({x,y},i)=>{
    const handle=shape(group,'circle',{cx:x,cy:y,r:selected&&!item.locked?5:3,fill:'var(--bg-panel)',stroke:color,'stroke-width':2});
    if(selected&&!item.locked) hit(handle,anchorKeys[i]);
    if(item.showLabel!==false) label(x,y+(y<(points[i-1]||points[1]||points[i]).y?-10:18),pattern.labels[i]);
  });
}
