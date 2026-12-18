// Manual labels and comparison guides only. No pattern classification or signals.
const manualPatterns={
  xabcd:{labels:'XABCD',templates:{custom:'XABCD',gartley:'Gartley · AD/XA 0.786',bat:'Bat · AD/XA 0.886',butterfly:'Butterfly · AD/XA 1.27',crab:'Crab · AD/XA 1.618'}},
  abcd:{labels:'ABCD',templates:{custom:'ABCD',equal:'AB=CD · CD/AB 1',extended:'Extended · CD/AB 1.27'}}
};
function paintRatioLabels({item,anchors,points,shape,group,color,label}) {
  const pattern=manualPatterns[item.type];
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
