// One click sequence, hit target and editable handle layer for point-based tools.
const pointTools={gann:{labels:'AB'},impulse:{labels:'012345'},correction:{labels:'0ABC'},pitchfork:{labels:'ABC'},
  fibfan:{labels:'AB'},fibtime:{labels:'AB'},fibchannel:{labels:'ABC'},cycles:{labels:'AB'},
  dateRange:{labels:'AB'},priceRange:{labels:'AB'},...manualPatterns,extension:{labels:'ABC'},channel:{labels:'ABC'},
  triangle:{labels:'ABC'},ellipse:{labels:'AB'}};
function addToolAnchor(point,list,id) {
  const type=activeDrawTool, pattern=pointTools[type];
  pendingPoint??=[];
  pendingPoint.push(point);
  if(pendingPoint.length<pattern.labels.length) {
    document.getElementById('draw-hint-text').textContent=drawingTypes[type]+' · Place '+pattern.labels[pendingPoint.length];
    renderDrawings();
    return;
  }
  const item={type,id,color:defaultDrawColor,width:1.5,dash:''};
  if(manualPatterns[type]) Object.assign(item,{pattern:'custom',showRatios:true});
  if(type==='extension') Object.assign(item,preferences.read('extensionDefault')||{...extensionDefaults,color:defaultDrawColor});
  pendingPoint.forEach((p,i)=>item[anchorKeys[i]]=p);
  list.push(item);
  createDrawing(list);
  setDrawTool('cursor');
  selectDrawing(id);
}

// Append after the other SVG markup so event handlers survive legacy innerHTML writes.
function paintPointTool(item,anchors,preview=false) {
  const pattern=pointTools[item.type], points=anchors.map(chartCoordToPixel);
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
  const color=item.color;
  const label=(x,y,text)=>shape(group,'text',{x,y,fill:color,'font-size':11,'text-anchor':'middle',
    stroke:'var(--bg-main)','stroke-width':3,'paint-order':'stroke'},text);
  function stroke(tag,attrs) {
    hit(shape(group,tag,{...attrs,stroke:'transparent','stroke-width':14,fill:'none'}),'move');
    shape(group,tag,{...attrs,stroke:color,'stroke-width':item.width||1.5,
      'stroke-dasharray':item.dash||'none',fill:'none'});
  }
  const line=vertices=>stroke('polyline',{points:vertices.map(p=>[p.x,p.y]).join(' ')});
  const [a,b,c]=points;
  if(preview) line(points);
  else if(['impulse','correction'].includes(item.type)) line(points);
  else if(['gann','pitchfork','fibfan','fibtime','fibchannel','cycles'].includes(item.type)){
    projectionLines(item.type,points,svgCanvas.clientWidth,svgCanvas.clientHeight).forEach(line);
  }else if(item.type==='dateRange'||item.type==='priceRange'){
    line([a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a]);
    const [start,end]=anchors;
    const delta=end.price-start.price;
    if(item.showLabel!==false) label((a.x+b.x)/2,Math.min(a.y,b.y)-9,item.type==='dateRange'?
      Math.abs(resolveIndex(end)-resolveIndex(start))+' bars':delta.toFixed(2)+' · '+(100*delta/start.price).toFixed(2)+'%');
  }
  else if(item.type==='ellipse') stroke('ellipse',ellipseBounds(a,b));
  else if(item.type==='triangle') line([a,b,c,a]);
  else if(item.type==='channel') {
    line([a,b]);
    line([c,channelEnd(a,b,c)]);
  } else {
    if(item.type==='extension'){
      const levels=shape(group,'g',{});
      levels.innerHTML=fibMarkup(item,a,c,svgCanvas.clientWidth);
      hit(levels,'move');
    } else paintRatioLabels({item,anchors,points,shape,group,color,label});
    line(points);
  }
  points.forEach(({x,y},i)=>{
    const handle=shape(group,'circle',{cx:x,cy:y,r:selected&&!item.locked?5:3,fill:'var(--bg-panel)',stroke:color,'stroke-width':2});
    if(selected&&!item.locked) hit(handle,anchorKeys[i]);
    if((preview||manualPatterns[item.type]||['impulse','correction'].includes(item.type)) && item.showLabel!==false) label(x,y+(y<(points[i-1]||points[1]||points[i]).y?-10:18),pattern.labels[i]);
  });
}
