function renderNetwork(out,{items,lookback,method,dates}){
  const main=element(out,'article'),info=element(out,'article');
  const bar=ResearchDesk.block(main,'intel-bar'),select=ResearchDesk.select;
  const palette=['#45c7bb','#ffa93b','#ae95ff','#6faef8','#f17697','#d7cc65'];
  const series=items.map(a=>a.values);
  const mode=select(bar,'Network type',{mst:'Minimum spanning tree',threshold:'Correlation threshold'},'mst',draw);
  const cut=select(bar,'Minimum correlation',{'.3':'r ≥ .30','.5':'r ≥ .50','.7':'r ≥ .70','.9':'r ≥ .90'},'.5',draw);
  const count=select(bar,'Clusters',Object.fromEntries(palette.slice(0,items.length).map((_,i)=>[i+1,(i+1)+' clusters'])),String(Math.min(3,items.length-1)),draw);
  const color=select(bar,'Color by',{cluster:'Cluster',sector:'Sector',theme:'First theme'},'cluster',draw);
  const plot=element(main,'section'),summary=element(main,'div');
  const groups=MarketDesk.groups(null);
  const label=i=>items[i].name.length>14?'#'+(i+1):items[i].name;
  let selected=0,choose;
  const picker=select(bar,'Inspect asset',Object.fromEntries(items.map((a,i)=>[i,a.name])),'0',v=>choose?.(+v));
  action(bar,'Dendrogram',()=>summary.querySelector('canvas')?.scrollIntoView({block:'center'}));
  action(bar,'Graph',()=>plot.scrollIntoView({block:'start'}));
  function draw(){
    cut.disabled=mode.value==='mst';
    plot.replaceChildren();info.replaceChildren();summary.replaceChildren();
    const k=+count.value;
    let model;
    try{model=Clusters.tree(series,method,lookback,k);}
    catch(e){element(plot,'p',e.message);return;}
    const links=mode.value==='mst'?model.mst:model.edges.filter(e=>e.r>=+cut.value);
    const categories=items.map((a,i)=>color.value==='cluster'?'Cluster '+(model.membership[i]+1):
      a.mode==='stock'?groups.find(g=>g.mode===color.value&&g.members.includes(a.name))?.name||'Unclassified':a.name);
    element(plot,'p',mode.value==='mst'
      ?'MST · minimum total distance · n − 1 edges. Weak links can connect groups. Dashed red indicates negative correlation.'
      :'Threshold · all pairs with r ≥ '+cut.value+'. Isolated assets are possible.');
    if(!links.length)element(plot,'p','No links meet this threshold.');
    const legend=[...new Set(categories)];
    const nodes=model.root.members.map((id,i)=>{
      const t=2*Math.PI*i/items.length;
      return {id,x:460+360*Math.cos(t),y:300+260*Math.sin(t),label:label(id),
        color:palette[legend.indexOf(categories[id])%palette.length]};
    });
    const inspect=id=>{
      selected=id;picker.value=String(id);info.replaceChildren();
      const a=items[id],near=links.filter(l=>l.source===id||l.target===id);
      element(info,'h2',a.name);
      element(info,'p',categories[id]+' · degree '+near.length+' / '+(items.length-1));
      if(a.mode==='stock')action(info,'Open chart ↗',()=>ResearchDesk.open(a.name));
      else element(info,'p',a.members.length+' current proxy members');
      element(info,'h3','Connected assets');
      for(const e of near){
        const j=e.source===id?e.target:e.source;
        action(info,items[j].name+' · '+e.label,()=>inspect(j));
      }
      plot.querySelectorAll('circle').forEach((c,i)=>c.setAttribute('r',nodes[i].id===id?15:9));
      element(info,'h3','Assets');
      items.forEach((v,i)=>{
        const b=action(info,(i+1)+' · '+v.name,()=>inspect(i));
        b.style.borderLeft='4px solid '+nodes.find(n=>n.id===i).color;
        b.setAttribute('aria-pressed',id===i);
      });
    };
    choose=inspect;
    networkView(plot,{nodes,links},inspect);inspect(selected);
    let stability='unavailable';
    try{
      const earlier=Clusters.tree(series.map(a=>a.slice(0,-lookback)),method,lookback,k);
      if(k>1&&k<items.length)stability=(Clusters.agreement(earlier.membership,model.membership)*100).toFixed(1)+'%';
    }catch{/* Missing previous common history. */}
    element(summary,'p',model.ids.length+' common returns · through '+dates[model.ids.at(-1)]+' · '+links.length+' edges · prior-window pair agreement '+stability);
    element(summary,'p','Equal weights on shared observations. Breadth = positive latest members. Current groups carry survivorship bias. Correlation does not establish causation.');
    model.summaries.forEach((g,i)=>{
      const box=element(summary,'details');
      element(box,'summary','Cluster '+(i+1)+' · '+g.members.length+' assets · '+(100*g.return).toFixed(2)+'% · breadth '+(g.breadth*100).toFixed(0)+'%');
      for(const j of g.members)action(box,items[j].name,()=>inspect(j));
    });
    element(summary,'h3','Average linkage · distance 0–2');
    const canvas=element(summary,'canvas');
    canvas.width=780;canvas.height=items.length*26;
    canvas.style.height='auto';
    const c=canvas.getContext('2d');c.strokeStyle='#8996a9';c.fillStyle='#8898ac';c.font='16px sans-serif';
    function branch(node){
      const x=160+300*node.height;
      if(!node.a){
        const y=13+model.root.members.indexOf(node.members[0])*26;
        c.fillText(label(node.members[0]),2,y+4,154);return {x,y};
      }
      const a=branch(node.a),b=branch(node.b);
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(x,a.y);c.lineTo(x,b.y);c.lineTo(b.x,b.y);c.stroke();
      return {x,y:(a.y+b.y)/2};
    }
    branch(model.root);
    canvas.ariaLabel='Average linkage dendrogram · select a leaf to inspect';
    canvas.onclick=e=>{
      const y=e.clientY-canvas.getBoundingClientRect().top;
      const id=model.root.members[Math.floor(y*items.length/canvas.getBoundingClientRect().height)];
      if(id!=null){inspect(id);info.scrollIntoView({block:'nearest'});}
    };
  }
  draw();
}
