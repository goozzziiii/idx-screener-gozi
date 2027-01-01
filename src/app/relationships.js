// Shared selection and retrieval for market relationship views.
const relationshipState=new WeakMap();
let relationshipReturns=new WeakMap();
async function relationshipDesk(page,network=false){
  const {block,select}=ResearchDesk;
  const root=block(page,'intel relations');
  const controls=element(root,'article');
  const bar=block(controls,'intel-bar');
  const stocks=market.getSymbols().filter(s=>s!=='IHSG').sort();
  const groups=MarketDesk.groups(await market.getMacro()),assets=new Map();
  if(!root.isConnected)return;
  const state=relationshipState.get(market.version)||{};
  relationshipState.set(market.version,state);
  for(const s of ['IHSG',...stocks])assets.set(s,{name:s,mode:'stock',members:[s]});
  for(const g of groups)assets.set(MarketDesk.groupKey(g),{...g,name:MarketDesk.groupLabel(g)});
  const defaults=network?stocks.filter(s=>market.getSnapshot(s)?.last_date===market.getSnapshot('IHSG')?.last_date):stocks;
  const selected=new Set(state.selected?.filter(id=>assets.has(id))||['IHSG',...(defaults.length?defaults:stocks).slice(0,7)]);
  let ticket=0;
  const tf=select(bar,'Timeframe',{'1d':'Daily','1w':'Weekly'},state.tf||'1d',invalidate);
  const windowSize=select(bar,'Lookback',{20:'20 bars',60:'60 bars',120:'120 bars',250:'250 bars'},state.windowSize||'60',invalidate);
  const method=select(bar,'Correlation',{pearson:'Pearson',spearman:'Spearman'},state.method||'pearson',invalidate);
  const basis=select(bar,'Returns',{raw:'Simple returns',excess:'Excess vs IHSG'},state.basis||'raw',()=>{
    if(basis.value==='excess')selected.delete('IHSG');
    update();
  });
  const eligibility=network?element(controls,'p'):null;

  const cancel=action(bar,'Cancel',()=>{invalidate(false);status.textContent='Cancelled';});
  cancel.hidden=true;
  const config=element(controls,'details');
  element(config,'summary','Choose instruments & baskets');
  const filters=block(config,'intel-bar');
  const mode=select(filters,'Asset group',{stock:'Stocks',...MarketDesk.modes},state.mode||'stock',choices);
  const available=new Set(['stock',...groups.map(g=>g.mode)]);
  for(const option of mode.options)if(!available.has(option.value)){
    option.disabled=true;option.text+=' · N/A';
  }
  if(!available.has(mode.value))mode.value='stock';
  const search=element(filters,'input');search.placeholder='Search assets';search.ariaLabel=search.placeholder;
  search.oninput=choices;
  const membership=select(filters,'Member of',Object.fromEntries([['all','All memberships'],...groups.map(g=>[MarketDesk.groupKey(g),MarketDesk.groupLabel(g)])]),state.membership||'all',choices);
  const minimum=(name)=>{
    const el=element(filters,'input');el.type='number';el.min=0;el.placeholder=name;el.ariaLabel=name;
    el.oninput=choices;return el;
  };
  const liquidity=minimum('Min value · Rp bn'),cap=minimum('Min cap · Rp tn');
  search.value=state.search||'';
  liquidity.value=state.liquidity||'';
  cap.value=state.cap||'';
  function eligible(id){
    if(mode.value!=='stock')return true;
    if(membership.value!=='all'&&!assets.get(membership.value)?.members.includes(id))return false;
    const row=market.getSnapshot(id);
    return (!liquidity.value||Number.isFinite(row?.tx_miliar)&&row.tx_miliar>=+liquidity.value)&&
      (!cap.value||Number.isFinite(row?.market_cap_t)&&row.market_cap_t>=+cap.value);
  }
  const matches=block(config,'intel-bar'),list=block(controls,'intel-bar');
  const status=element(controls,'p');status.role='status';
  const diagnostics=element(controls,'section');
  const out=block(root,'relationship-results');
  let timer;

  function invalidate(auto=true){
    Object.assign(state,{selected:[...selected],tf:tf.value,windowSize:windowSize.value,method:method.value,basis:basis.value});
    clearTimeout(timer);
    if(auto!==false)timer=setTimeout(()=>{if(root.isConnected)compute();},180);
    root.inputs=JSON.stringify(state);
    ticket++;cancel.hidden=true;
    if(eligibility)eligibility.textContent='Eligibility · ≥'+Math.ceil(+windowSize.value*.8)+' shared '+tf.selectedOptions[0].text.toLowerCase()+
      ' returns in '+windowSize.value+' bars. Constant series are excluded.'+(basis.value==='excess'?' IHSG is the benchmark only.':'');
    diagnostics.replaceChildren();out.replaceChildren();status.textContent='Choose 2–24 assets · proxy baskets use current members';
  }
  function choices(){
    Object.assign(state,{mode:mode.value,membership:membership.value,search:search.value,liquidity:liquidity.value,cap:cap.value});
    root.inputs=JSON.stringify(state);
    matches.replaceChildren();
    const items=[...assets].filter(([id,a])=>a.mode===mode.value&&eligible(id)&&!(basis.value==='excess'&&id==='IHSG')
      && a.name.toLowerCase().includes(search.value.toLowerCase()));
    for(const [id,a] of items.slice(0,32)){
      const btn=action(matches,a.name,()=>{
        if(selected.has(id))selected.delete(id);
        else if(selected.size<24)selected.add(id);
        else return showToast('Choose up to 24 assets');
        update();
      });
      btn.setAttribute('aria-pressed',selected.has(id));
    }
    element(matches,'small',items.length+' found · first 32 shown');
  }
  function update(){
    invalidate();choices();list.replaceChildren();
    for(const id of selected)action(list,assets.get(id).name+' ×',()=>{selected.delete(id);update();});
    action(list,'Clear',()=>{selected.clear();update();});
  }
  update();
  async function compute(){
    invalidate(false);
    if(selected.size<2){status.textContent='Select at least two instruments to continue.';return;}
    const id=ticket,frame=tf.value,lookback=+windowSize.value;
    const active=()=>id===ticket&&root.isConnected;
    cancel.hidden=false;
    try{
      const index=(await Intelligence.history('IHSG'))?.[frame]?.candles;
      if(!index?.length)throw Error('Missing IHSG calendar');
      // Each timeframe has its own benchmark array. Retain only aligned returns,
      // never failed reads, ranking results or eligibility decisions.
      if(!relationshipReturns.has(index))relationshipReturns.set(index,new Map([['IHSG',Relationships.returns(index)]]));
      const saved=relationshipReturns.get(index),ref=saved.get('IHSG'),cache=new Map([['IHSG',ref]]);
      const items=[...selected].map(k=>({...assets.get(k)}));
      const symbols=[...new Set(items.flatMap(a=>a.members))];
      for(let i=0;i<symbols.length;i+=8){
        if(!active())return;
        status.textContent='Loading '+i+' / '+symbols.length;
        await Promise.all(symbols.slice(i,i+8).map(async s=>{
          if(saved.has(s)){cache.set(s,saved.get(s));return;}
          try{
            const data=(await Intelligence.history(s))?.[frame];
            const values=Relationships.returns(MarketDesk.aligned(index,s,data));
            if(data?.candles?.length)saved.set(s,values);
            cache.set(s,values);
          }catch{cache.set(s,ref.map(()=>null));}
        }));
        await new Promise(done=>setTimeout(done,0));
      }
      if(!active())return;
      for(const a of items){
        const raw=Relationships.basket(a.members.map(s=>cache.get(s)));
        a.values=basis.value==='raw'?raw:raw.map((v,i)=>v==null||ref[i]==null?null:v-ref[i]);
      }
      status.textContent=items.length+' assets · '+lookback+' bars through '+index.at(-1).time+' · '+frame+' · '+method.value;
      const model={items,lookback,method:method.value,dates:index.slice(1).map(b=>b.time)};
      if(network){
        const {rows,keep,minimum}=Clusters.eligible(items.map(a=>a.values),lookback,model.method);
        const ids=[...selected],excluded=rows.filter(r=>r.reason);
        status.textContent=keep.length+' / '+items.length+' eligible · '+(model.dates.slice(-lookback)[0]||'—')+' – '+index.at(-1).time+' · minimum '+minimum+' / '+lookback+' shared returns';
        const detail=element(diagnostics,'details');detail.open=!!excluded.length;
        element(detail,'summary','Eligibility · '+excluded.length+' excluded');
        for(const r of rows)element(detail,'p',items[r.i].name+' · '+r.n+' / '+lookback+' · '+(r.reason||'eligible'));
        if(keep.length<2)return element(diagnostics,'p','No valid pair. Choose different assets or a shorter window.');
        if(excluded.length)action(diagnostics,'Rebuild with eligible assets',()=>{
          for(const r of excluded)selected.delete(ids[r.i]);
          update();compute();
        });
        renderNetwork(out,{...model,items:keep.map(i=>items[i])});
      }
      else correlationMatrix(out,model);
    }catch(error){if(active())status.textContent=error.message;}
    finally{if(active()){cancel.hidden=true;}}
  }
}

function correlationMatrix(out,{items,lookback,method,dates}){
  const fmt=v=>v==null?'—':v.toFixed(3);
  const main=element(out,'article'),inspector=element(out,'article');
  element(main,'h2','Return correlations');
  element(main,'p','Pairwise complete · minimum 80% of window. Baskets equally weight available returns at ≥80% coverage. Historical membership unverified.');
  const scroller=ResearchDesk.block(main,'market-table');
  const table=element(scroller,'table'),header=element(table,'tr');
  element(header,'th','Asset');
  items.forEach((a,i)=>{element(header,'th',String(i+1)).title=a.name;});
  const pairs=[],matrix=[];
  for(const [i,a] of items.entries()){
    const tr=element(table,'tr');element(tr,'th',(i+1)+' · '+a.name);
    matrix.push([]);
    for(const [j,b] of items.entries()){
      const p=Relationships.pair(a.values.slice(-lookback),b.values.slice(-lookback),method,Math.ceil(.8*lookback));
      matrix[i].push(p);
      const cell=element(tr,'td');
      const btn=action(cell,fmt(p.r),()=>inspect(a,b,p));
      btn.title=a.name+' / '+b.name+' · n='+p.n;
      btn.ariaLabel=btn.title+' · correlation '+fmt(p.r);
      btn.onclick=()=>{
        for(const cell of table.querySelectorAll('[aria-pressed=true]'))cell.setAttribute('aria-pressed','false');
        btn.setAttribute('aria-pressed','true');inspect(a,b,p);
        if(innerWidth<768)inspector.scrollIntoView({block:'start'});
      };
      if(p.r!=null){
        cell.style.background='color-mix(in srgb,var(--'+(p.r>0?'bull':'bear')+') '+Math.round(45*Math.abs(p.r))+'%,var(--bg-sub))';
        if(i<j)pairs.push({a,b,p});
      }
    }
  }
  pairs.sort((a,b)=>a.p.r-b.p.r);
  for(const [title,row] of [['Most negative',pairs[0]],['Most positive',pairs.at(-1)]]){
    if(!row||(title==='Most negative'?row.p.r>=0:row.p.r<=0))continue;
    action(main,title+' · '+row.a.name+' / '+row.b.name+' '+fmt(row.p.r),()=>inspect(row.a,row.b,row.p));
  }
  if(screenerData.metadata?.scope==='personal')action(main,'Export matrix CSV',()=>{
    const quote=s=>'"'+String(s).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const csv=['asset a,asset b,r,n,method,bars,through'];
    matrix.forEach((row,i)=>row.forEach((p,j)=>{
      if(i<j)csv.push([quote(items[i].name),quote(items[j].name),p.r,p.n,method,lookback,dates.at(-1)].join(','));
    }));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv.join('\r\n')],{type:'text/csv'}));
    a.download='correlations.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  });
  function inspect(a,b,p){
    inspector.replaceChildren();
    element(inspector,'h2',a.name+' / '+b.name);
    element(inspector,'p','r '+fmt(p.r)+' · n '+p.n+' · distance '+fmt(p.distance));
    const rolling=Relationships.rolling(a.values,b.values,method,lookback);
    element(inspector,'h3','Rolling r · SD '+fmt(rolling.sd));
    const draw=()=>{
      const canvas=element(inspector,'canvas');canvas.width=560;canvas.height=210;
      return canvas.getContext('2d');
    };
    const ctx=draw();
    ctx.strokeStyle='#27afbb';ctx.lineWidth=3;
    const values=rolling.values;
    let broken=true;
    values.forEach((v,i)=>{
      if(v==null){broken=true;return;}
      const x=4+i*552/Math.max(1,values.length-1),y=105-v*98;
      if(broken)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      ctx.fillStyle='#27afbb';ctx.fillRect(x-2,y-2,4,4);broken=false;
    });
    ctx.stroke();
    element(inspector,'small',values.length?dates[lookback-1]+' → '+dates.at(-1)+' · scale −1 to +1':'Incomplete history');
    element(inspector,'h3','Return scatter · X first, Y second');
    const c=draw(),xs=a.values.slice(-lookback),ys=b.values.slice(-lookback);
    const bound=Math.max(.00001,...xs.concat(ys).map(Math.abs));
    c.fillStyle='#8994a6';c.fillRect(280,0,1,210);c.fillRect(0,105,560,1);c.fillStyle='#e7a537';
    xs.forEach((v,i)=>{if(v!=null&&ys[i]!=null)c.fillRect(277+v*270/bound,102-ys[i]*98/bound,6,6);});
    element(inspector,'small','Both axes ±'+(bound*100).toFixed(2)+'% · n '+p.n);
  }
  inspect(items[0],items[1],matrix[0][1]);
}
